# Home Assistant Blueprints

My personal collection of Home Assistant blueprints.

## Blueprints

| Blueprint | Type | What it does | Import |
| --- | --- | --- | --- |
| Dual-Sensor Occupancy Control | automation | Uses one set of occupancy sensors to turn lights/fans/climate on, and a second set to handle the off delay. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/presence_dual_sensor_control.yaml) |
| Toilet/Bathroom Exhaust Fan Controller | automation | Runs an exhaust fan from presence and humidity, using a rising-humidity trend and a rolling 10th-percentile baseline to decide when to stop. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/toilet_exhaust_fan_optimized.yaml) |
| **Z1 Pro Slider Control** | automation | Unified climate or cover control with an Aqara Z1 Pro slider (fast swipe = full action, normal swipe = proportional). | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/z1_pro_slider_blueprint.yaml) |
| Z1 Pro Slider Climate Control | automation | (Legacy) Controls a climate entity with an Aqara Z1 Pro slider through Zigbee2MQTT. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/z1_pro_climate_slider_blueprint.yaml) |
| Z1 Pro Curtain Slider Control | automation | (Legacy) Opens, closes, or nudges a curtain or curtain group with an Aqara Z1 Pro touch slider. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/z1_pro_curtain_blueprint.yaml) |
| Tuya watering request (resend duration) | script | Resends the current run duration to a LocalTuya DP 56 number entity to request a watering run. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/script/tuya_watering_request.yaml) |

| Template fan from switches and a speed-level select | template | Creates a `fan` entity (on/off, configurable number of speeds and percentages, optional direction and oscillation) from separate switch and select entities, for example a Tuya ceiling fan. | [Manual install](#template-blueprints) |

## Template blueprints

Template blueprints don't have a page in the Home Assistant UI, so they are installed and used through files.

1. Copy `blueprints/template/template_fan_switch_level_select.yaml` to `config/blueprints/template/` on your Home Assistant system.
2. Add the entity to `configuration.yaml` (or a file it includes), filling in your own entity IDs:

   ```yaml
   template:
     - use_blueprint:
         path: template_fan_switch_level_select.yaml
         input:
           fan_switch: switch.bedroom_fan
           level_select: select.bedroom_fan_level
           speed_count: 6
           level_options: "1, 2, 3, 4, 5, 6"   # optional, only needed for custom option names
           speed_percentages: "17, 34, 51, 68, 85, 100"   # optional
           reverse_switch: switch.bedroom_fan_wind_reverse   # optional
           swing_switch: switch.bedroom_fan_horizontal_swing   # optional
       name: "Bedroom Ceiling Fan"
       unique_id: bedroom_ceiling_fan
   ```

3. Reload template entities (**Developer tools > YAML > Template entities**) or restart Home Assistant.

Inputs for the template fan:

| Input | Required | Notes |
| --- | --- | --- |
| `fan_switch` | yes | Switch that turns the fan on and off. |
| `level_select` | yes | Select that holds the speed level. By default its options are the level numbers `1`, `2`, ... up to `speed_count`. |
| `level_options` | no | Comma-separated option names of the select, slowest to fastest, for example `low, medium, high`. It needs exactly `speed_count` values. If empty, or the number of values doesn't match, the level numbers `1`, `2`, ... are used. |
| `speed_count` | no, default `6` | Number of speed levels. |
| `speed_percentages` | no | Comma-separated percentage per level, slowest to fastest. It needs exactly `speed_count` values. If empty, or the number of values doesn't match, the speeds are spaced evenly (for 6 speeds: 17, 34, 50, 67, 84, 100). |
| `reverse_switch` | no | Switch for direction: on is `forward`, off is `reverse`. |
| `swing_switch` | no | Switch for oscillation. |

Home Assistant decides which fan controls to show from the template fan configuration, and a blueprint can't leave parts of it out. If you leave `reverse_switch` or `swing_switch` empty, the direction or oscillation controls may still appear on the fan but do nothing.

Each blueprint creates one entity. To add another fan, add another `use_blueprint` entry with different inputs and a different `unique_id`.

## Installing manually

1. Go to **Settings > Automations & scenes > Blueprints**.
2. Select **Import blueprint** and paste the GitHub URL of the YAML file.
3. Select **Preview**, then **Import blueprint**.

You can also copy a file into `config/blueprints/automation/` or `config/blueprints/script/` on your Home Assistant system.

## License

MIT. See [LICENSE](LICENSE).

## Repository layout

```text
blueprints/
├── automation/   # automation blueprints
├── script/       # script blueprints
└── template/     # template entity blueprints
```
