// Based on the Aqara C4 converter by hippoxd91:
// https://github.com/Koenkk/zigbee2mqtt/issues/30985
// That submission was not merged. This file adds per-side controls and calibration.

const m = require('zigbee-herdsman-converters/lib/modernExtend');
const exposes = require('zigbee-herdsman-converters/lib/exposes');
const e = exposes.presets;
const ea = exposes.access;

const manufacturerCode = 0x115f;
const lumidef = {manufacturerCode, disableDefaultResponse: true};
const aimed = new Map();
const justClosed = new Map();
const displayed = new Map();
const calibrating = new Map();
const calibrationEnds = new Map();

function aimKey(device, side) {
    return `${device.ieeeAddr}:${sideEndpointId(device, side)}`;
}

function displayedKey(device, endpointId) {
    return `${device.ieeeAddr}:${endpointId}`;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function sideEndpointId(device, side) {
    const swapped = !!(device.meta && device.meta.swap_sides);
    if (side === 'both') return 1;
    if (side === 'left') return swapped ? 3 : 2;
    return swapped ? 2 : 3;
}

function sideFromEndpointId(device, endpointId) {
    const swapped = !!(device.meta && device.meta.swap_sides);
    if (endpointId === 1) return 'both';
    if (endpointId === (swapped ? 3 : 2)) return 'left';
    if (endpointId === (swapped ? 2 : 3)) return 'right';
}

function rightReversed(device) {
    return !!(device.meta && device.meta.reverse_right);
}

function reversedEndpointId(device) {
    if (!rightReversed(device)) return null;
    if (!device.meta) device.meta = {};
    if (device.meta.reversed_endpoint !== 2 && device.meta.reversed_endpoint !== 3) {
        device.meta.reversed_endpoint = sideEndpointId(device, 'right');
        if (typeof device.save === 'function') device.save();
    }
    return device.meta.reversed_endpoint;
}

function sideIsReversed(device, side) {
    const endpointId = reversedEndpointId(device);
    return endpointId != null && sideEndpointId(device, side) === endpointId;
}

function sideFromCommand(key, meta) {
    if (meta && (meta.endpoint_name === 'left' || meta.endpoint_name === 'right' || meta.endpoint_name === 'both')) {
        return meta.endpoint_name;
    }
    const match = String(key).match(/_(left|right|both)$/);
    return match ? match[1] : undefined;
}

function commandState(meta, side, payload) {
    if (meta && meta.endpoint_name) return {state: payload};
    const prefixed = {};
    for (const [name, value] of Object.entries(payload)) prefixed[`${name}_${side}`] = value;
    return {state: prefixed};
}

function curtainCover(side, title) {
    const cover = e.cover_position().withEndpoint(side);
    cover.withLabel(title);
    for (const feature of cover.features) {
        if (feature.name === 'state') {
            feature.withLabel(title).withDescription(`Open, close, or stop the ${title.toLowerCase()}`);
        }
        if (feature.name === 'position') {
            feature.withLabel(`${title} position`).withDescription(`Position of the ${title.toLowerCase()}. 100 is fully open, 0 is the closed limit for this side.`);
        }
    }
    return cover;
}

const fz_position = {
    cluster: 'closuresWindowCovering',
    type: ['attributeReport', 'readResponse'],
    convert: (model, msg, publish, options, meta) => {
        const raw = msg.data.currentPositionLiftPercentage;
        if (raw === undefined || raw > 100) return;
        const side = sideFromEndpointId(meta.device, msg.endpoint.ID);
        if (!side) return;
        // The combined endpoint reports one percentage and ignores the right-motor reverse.
        if (side === 'both' && rightReversed(meta.device)) return;
        // The reversed motor reports 0 at fully open and 100 at fully closed.
        // Show the opposite, so the slider matches the other curtain.
        const position = sideIsReversed(meta.device, side) ? 100 - raw : raw;
        // Home Assistant's cover group uses this open/closed state for each
        // member. Leaving it at CLOSE while the position is 41 keeps the row
        // shown as fully closed.
        displayed.set(displayedKey(meta.device, msg.endpoint.ID), position);
        // Home Assistant disables Open at 100% and Close at 0%. During
        // calibration the ends are not known yet, so keep both buttons available.
        if (calibrating.get(aimKey(meta.device, side))) {
            return {
                [`position_${side}`]: 50,
                [`state_${side}`]: 'STOP',
            };
        }
        const payload = {
            [`position_${side}`]: position,
            [`state_${side}`]: position === 0 ? 'CLOSE' : 'OPEN',
        };
        return payload;
    },
};

const fz_lumi = {
    cluster: 'manuSpecificLumi',
    type: ['attributeReport', 'readResponse'],
    convert: (model, msg, publish, options, meta) => {
        const payload = {};
        const calibrated = msg.data.curtainCalibrated !== undefined ? msg.data.curtainCalibrated : msg.data[0x0402];
        if (calibrated !== undefined) {
            const side = sideFromEndpointId(meta.device, msg.endpoint.ID);
            if (side) payload[`calibrated_${side}`] = calibrated === 1 || calibrated === true;
        }
        if (msg.data[0x0421] !== undefined && msg.endpoint.ID === 1) {
            payload.motor_state = {0: 'Closing', 1: 'Opening', 2: 'Stopped', 3: 'Blocked'}[msg.data[0x0421]];
        }
        if (msg.data[0x043b] !== undefined && msg.endpoint.ID === 1) {
            payload.speed = msg.data[0x043b];
        }
        return payload;
    },
};

function wireCommand(side, value, device) {
    let command = {OPEN: 'upOpen', CLOSE: 'downClose', STOP: 'stop', open: 'upOpen', close: 'downClose', stop: 'stop'}[value];
    const reversed = sideIsReversed(device, side);
    if (reversed && command === 'upOpen') command = 'downClose';
    else if (reversed && command === 'downClose') command = 'upOpen';
    return command;
}

function wirePercentage(value) {
    return Number(value);
}

async function readPosition(device, side) {
    const ep = device.getEndpoint(sideEndpointId(device, side));
    await ep.read('closuresWindowCovering', ['currentPositionLiftPercentage']);
}

function watchPosition(device, side) {
    const run = async () => {
        for (let i = 0; i < 8; i++) {
            await sleep(500);
            try {
                await readPosition(device, side);
            } catch (err) {
                // The motor often ignores a position read while it is moving.
            }
        }
    };
    run();
}

async function commandSide(device, side, value) {
    const ep = device.getEndpoint(sideEndpointId(device, side));
    await ep.command('closuresWindowCovering', wireCommand(side, value, device), {});
    const motion = String(value).toLowerCase();
    if (motion === 'open') aimed.set(aimKey(device, side), 100);
    if (motion === 'close') aimed.set(aimKey(device, side), 0);
    if (motion !== 'stop') watchPosition(device, side);
}

async function positionSide(device, side, value, meta) {
    const ep = device.getEndpoint(sideEndpointId(device, side));
    const ui = Math.max(0, Math.min(100, Number(value)));
    // A position percentage from the closed stop runs the right motor past
    // that limit. Drive it with Open and Close, which already stop at the limits.
    if (sideIsReversed(device, side)) {
        const key = aimKey(device, side);
        const reported = displayed.get(key);
        const current = reported !== undefined ? reported : (aimed.has(key) ? aimed.get(key) : 0);
        // 0 and 100 have to run to the calibrated stop. A timed move stops
        // early, then records the requested end, so the next move to that
        // end is skipped while the panel is still part way.
        if (ui === 0) {
            await commandSide(device, side, 'CLOSE');
            justClosed.set(key, true);
            return;
        }
        if (ui === 100) {
            await commandSide(device, side, 'OPEN');
            justClosed.set(key, false);
            return;
        }
        if (Math.abs(ui - current) < 1) return;
        if (justClosed.get(key)) {
            if (ui <= current) return;
            const command = wireCommand(side, 'OPEN', device);
            if (meta && meta.logger) meta.logger.info(`C4 ${side} leave closed stop via ${command} for 1500ms`);
            await ep.command('closuresWindowCovering', command, {});
            await sleep(1500);
            await ep.command('closuresWindowCovering', 'stop', {});
            justClosed.set(key, false);
            watchPosition(device, side);
            return;
        }
        const opening = ui > current;
        if (!opening && current <= 0) return;
        const command = wireCommand(side, opening ? 'OPEN' : 'CLOSE', device);
        const ms = Math.min(4000, Math.max(1000, Math.abs(ui - current) * 40));
        if (meta && meta.logger) meta.logger.info(`C4 ${side} ${current} -> ${ui} via ${command} for ${ms}ms`);
        await ep.command('closuresWindowCovering', command, {});
        await sleep(ms);
        await ep.command('closuresWindowCovering', 'stop', {});
        watchPosition(device, side);
        return;
    }
    await ep.command('closuresWindowCovering', 'goToLiftPercentage', {percentageliftvalue: wirePercentage(ui)});
    watchPosition(device, side);
}

const tz_move = {
    key: ['state', 'state_both', 'state_left', 'state_right'],
    convertSet: async (entity, key, value, meta) => {
        const side = sideFromCommand(key, meta);
        if (!side) return;
        // The combined endpoint moves the right motor in its native direction.
        // With reverse on, drive each motor so the right one stays reversed.
        if (side === 'both' && rightReversed(meta.device)) {
            await commandSide(meta.device, 'left', value);
            await commandSide(meta.device, 'right', value);
            return;
        }
        await commandSide(meta.device, side, value);
        const motion = String(value).toUpperCase();
        if (motion === 'STOP') return;
        if (calibrating.get(aimKey(meta.device, side))) {
            return commandState(meta, side, {position: 50, state: 'STOP'});
        }
        const position = motion === 'OPEN' ? 100 : 0;
        return commandState(meta, side, {position, state: motion});
    },
};

const tz_position = {
    key: ['position', 'position_both', 'position_left', 'position_right'],
    convertSet: async (entity, key, value, meta) => {
        const side = sideFromCommand(key, meta);
        if (!side) return;
        if (side === 'both' && rightReversed(meta.device)) {
            await positionSide(meta.device, 'left', value, meta);
            await positionSide(meta.device, 'right', value, meta);
            return {state: {position_both: Number(value), position_left: Number(value), position_right: Number(value)}};
        }
        await positionSide(meta.device, side, value, meta);
        if (calibrating.get(aimKey(meta.device, side))) {
            return commandState(meta, side, {position: 50, state: 'STOP'});
        }
        return commandState(meta, side, {position: Number(value)});
    },
    convertGet: async (entity, key, meta) => {
        const side = sideFromCommand(key, meta);
        if (!side) return;
        const ep = meta.device.getEndpoint(sideEndpointId(meta.device, side));
        await ep.read('closuresWindowCovering', ['currentPositionLiftPercentage']);
    },
};

const tz_calibration = {
    key: ['calibration', 'calibration_both', 'calibration_left', 'calibration_right'],
    convertSet: async (entity, key, value, meta) => {
        const side = sideFromCommand(key, meta);
        if (!side) return;
        const ep = meta.device.getEndpoint(sideEndpointId(meta.device, side));
        // 0x01 is the motor's open end and 0x02 is its closed end, in the motor's
        // own direction. Reverse right flips that direction, so the two ends swap.
        // Writing them unswapped stores the window as the open end: Open is then
        // rejected, and Close runs past the window.
        const reversedRight = sideIsReversed(meta.device, side);
        const lookup = {
            'Set fully open': reversedRight ? 0x02 : 0x01,
            'Set fully closed': reversedRight ? 0x01 : 0x02,
            Reset: 0x00,
        };
        await ep.write('manuSpecificLumi', {0x0407: {value: lookup[value], type: 0x20}}, lumidef);
        const remembered = aimKey(meta.device, side);
        if (value === 'Reset') {
            aimed.delete(remembered);
            justClosed.delete(remembered);
            calibrationEnds.set(remembered, {open: false, closed: false});
            calibrating.set(remembered, true);
            return commandState(meta, side, {position: 50, state: 'STOP'});
        }
        const ends = calibrationEnds.get(remembered) || {open: false, closed: false};
        if (value === 'Set fully open') {
            aimed.set(remembered, 100);
            justClosed.set(remembered, false);
            ends.open = true;
        }
        if (value === 'Set fully closed') {
            aimed.set(remembered, 0);
            justClosed.set(remembered, true);
            ends.closed = true;
        }
        calibrationEnds.set(remembered, ends);
        calibrating.set(remembered, !(ends.open && ends.closed));
        if (calibrating.get(remembered)) {
            return commandState(meta, side, {position: 50, state: 'STOP'});
        }
        return commandState(meta, side, {
            position: value === 'Set fully open' ? 100 : 0,
            state: value === 'Set fully open' ? 'OPEN' : 'CLOSE',
        });
    },
};

const tz_speed = {
    key: ['speed'],
    convertSet: async (entity, key, value, meta) => {
        const ep = meta.device.getEndpoint(1);
        await ep.write('manuSpecificLumi', {0x043b: {value: Number(value), type: 0x20}}, lumidef);
        return {state: {speed: Number(value)}};
    },
    convertGet: async (entity, key, meta) => {
        await meta.device.getEndpoint(1).read('manuSpecificLumi', [0x043b], lumidef);
    },
};

const tz_swap_sides = {
    key: ['swap_sides'],
    convertSet: async (entity, key, value, meta) => {
        if (!meta.device.meta) meta.device.meta = {};
        meta.device.meta.swap_sides = value;
        meta.device.save();
        return {state: {swap_sides: value}};
    },
    convertGet: async (entity, key, meta) => {
        return {state: {swap_sides: !!(meta.device.meta && meta.device.meta.swap_sides)}};
    },
};

const tz_reverse_right = {
    key: ['reverse', 'reverse_right'],
    convertSet: async (entity, key, value, meta) => {
        if (!meta.device.meta) meta.device.meta = {};
        meta.device.meta.reverse_right = value;
        if (value) meta.device.meta.reversed_endpoint = sideEndpointId(meta.device, 'right');
        else delete meta.device.meta.reversed_endpoint;
        meta.device.save();
        return {state: {reverse_right: value}};
    },
    convertGet: async (entity, key, meta) => {
        return {state: {reverse_right: !!(meta.device.meta && meta.device.meta.reverse_right)}};
    },
};

module.exports = {
    zigbeeModel: ['lumi.curtain.acn010'],
    model: 'lumi.curtain.acn010',
    vendor: 'Aqara',
    description: 'Aqara Smart Curtain Motor C4',
    fromZigbee: [fz_position, fz_lumi],
    toZigbee: [tz_move, tz_position, tz_calibration, tz_speed, tz_swap_sides, tz_reverse_right],
    endpoint: (device) => {
        const swapped = !!(device.meta && device.meta.swap_sides);
        return {
            left: swapped ? 3 : 2,
            right: swapped ? 2 : 3,
        };
    },
    extend: [
        m.deviceAddCustomCluster('manuSpecificLumi', {
            name: 'manuSpecificLumi',
            ID: 0xfcc0,
            manufacturerCode,
            attributes: {
                curtainReverse: {name: 'curtainReverse', ID: 0x0400, type: 0x10, write: true},
                curtainHandOpen: {name: 'curtainHandOpen', ID: 0x0401, type: 0x10, write: true},
                curtainCalibrated: {name: 'curtainCalibrated', ID: 0x0402, type: 0x10},
            },
            commands: {},
            commandsResponse: {},
        }),
        m.binary({
            name: 'hand_open',
            cluster: 'manuSpecificLumi',
            attribute: 'curtainHandOpen',
            description: 'Pulling the curtain by hand starts the motor',
            valueOn: [true, 1],
            valueOff: [false, 0],
            zigbeeCommandOptions: {manufacturerCode},
            access: 'ALL',
            entityCategory: 'config',
        }),
    ],
    exposes: [
        curtainCover('left', 'Left curtain'),
        curtainCover('right', 'Right curtain'),
        e.enum('calibration_left', ea.SET, ['Set fully open', 'Set fully closed', 'Reset'])
            .withLabel('Left calibration')
            .withDescription('Move the left curtain to fully open, then Set fully open. Move it to fully closed, then Set fully closed. Reset clears the left limits.'),
        e.enum('calibration_right', ea.SET, ['Set fully open', 'Set fully closed', 'Reset'])
            .withLabel('Right calibration')
            .withDescription('Move the right curtain to fully open, then Set fully open. Move it to fully closed, then Set fully closed. Reset clears the right limits.'),
        e.binary('calibrated_left', ea.STATE, true, false).withLabel('Left calibrated').withDescription('Left motor has limits stored'),
        e.binary('calibrated_right', ea.STATE, true, false).withLabel('Right calibrated').withDescription('Right motor has limits stored'),
        e.enum('motor_state', ea.STATE, ['Opening', 'Closing', 'Stopped', 'Blocked']).withLabel('Motor state').withDescription('Current motor state'),
        e.numeric('speed', ea.ALL).withLabel('Speed').withValueMin(1).withValueMax(100).withUnit('%').withDescription('Motor speed'),
        e.binary('swap_sides', ea.STATE_SET, true, false).withLabel('Swap sides').withDescription('Swap which motor is called left and which is called right. Reverse right stays on the same motor.').withCategory('config'),
        e.binary('reverse_right', ea.STATE_SET, true, false).withLabel('Reverse right').withDescription('Open, Close, and the position slider are backwards on the control named Right').withCategory('config'),
    ],
    configure: async (device, coordinatorEndpoint) => {
        for (const endpointId of [1, 2, 3]) {
            const ep = device.getEndpoint(endpointId);
            await ep.bind('closuresWindowCovering', coordinatorEndpoint);
            await ep.configureReporting('closuresWindowCovering', [{
                attribute: 'currentPositionLiftPercentage',
                minimumReportInterval: 1,
                maximumReportInterval: 65000,
                reportableChange: 1,
            }]);
        }
    },
};
