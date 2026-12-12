# Aqara C4 curtain motor

External converter for the Aqara Smart Curtain Motor C4 (`lumi.curtain.acn010`, model DSKDJ11LM).

The device support and the first working converter were written by [hippoxd91](https://github.com/hippoxd91) in [Koenkk/zigbee2mqtt#30985](https://github.com/Koenkk/zigbee2mqtt/issues/30985). That submission was closed without being merged. This converter starts from that work and adds separate left and right controls, per-side calibration, and a reverse switch for the right motor.

Zigbee2MQTT does not include this motor. The converter adds separate controls for the left curtain and the right curtain, plus per-side calibration.

## Install

Zigbee2MQTT 2.11 and newer ignores external converters until this is in `configuration.yaml` (the Raw tab in Zigbee2MQTT settings). Restart after saving.

```yaml
advanced:
  enable_external_js: true
```

Copy [`aqara_c4.js`](aqara_c4.js) to the `external_converters` folder next to that `configuration.yaml`. On the Home Assistant app that path is:

```text
config/zigbee2mqtt/external_converters/aqara_c4.js
```

Restart Zigbee2MQTT. The log should include `Loaded external converter 'aqara_c4.js'.`

## Controls

| Control | What it does |
|---|---|
| Left curtain | Left panel only |
| Right curtain | Right panel only |
| Left / Right calibration | Stores that panel's open and closed limits |
| Reverse right | Flips Open, Close, and the position slider on the reversed motor |
| Swap sides | Renames which motor is left and which is right. Reverse right stays on the motor it was set on |

The two panels have different travel, so there is no combined control. In Home Assistant, add a cover group helper and put the left and right curtain covers in it.

100 on a position slider is fully open. 0 is fully closed. Close moves the number down.

## Calibrate one side

Use this when the window is not in the middle of the wall and the panels should meet at the middle of the window. Turn **Reverse right** on first if Open on the right panel moves it toward closed.

1. Run the left panel to the left end of the track. That is fully open.
2. On **Left calibration**, click **Reset**, then **Set fully open**.
3. Run the left panel until its edge is at the middle of the window. That is fully closed.
4. Click **Set fully closed**.
5. Repeat with the right panel, from the right end of the track to the same middle of the window.

With **Reverse right** on, those two right-side buttons write the opposite motor values. The right motor's own open direction is backwards, so the window has to be stored as its closed end. Reset the right side before setting the ends again. Otherwise the motor treats the window as fully open, refuses Open, and runs Close past the window.

In Home Assistant, press **Reset** before moving the curtain. Until both ends are saved, the cover stays at 50% so Open and Close both stay enabled. Zigbee2MQTT does not disable those buttons.
