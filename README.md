# Home Assistant Blueprints

My personal collection of Home Assistant blueprints.

## Blueprints

| Blueprint | Type | What it does | Import |
| --- | --- | --- | --- |
| Dual-Sensor Occupancy Control | automation | Uses one set of occupancy sensors to turn lights/fans/climate on, and a second set to handle the off delay. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/presence_dual_sensor_control.yaml) |
| Toilet/Bathroom Exhaust Fan Controller | automation | Runs an exhaust fan from presence and humidity, using a rising-humidity trend and a rolling 10th-percentile baseline to decide when to stop. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/toilet_exhaust_fan_optimized.yaml) |
| Z1 Pro Slider Climate Control | automation | Controls a climate entity with an Aqara Z1 Pro slider through Zigbee2MQTT. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/z1_pro_climate_slider_blueprint.yaml) |
| Z1 Pro Curtain Slider Control | automation | Opens, closes, or nudges a curtain or curtain group with an Aqara Z1 Pro touch slider. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/automation/z1_pro_curtain_blueprint.yaml) |
| Tuya watering request (resend duration) | script | Resends the current run duration to a LocalTuya DP 56 number entity to request a watering run. | [Import](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https://github.com/vijayarajng/ha-blueprints/blob/main/blueprints/script/tuya_watering_request.yaml) |

## Installing manually

1. Go to **Settings > Automations & scenes > Blueprints**.
2. Select **Import blueprint** and paste the GitHub URL of the YAML file.
3. Select **Preview**, then **Import blueprint**.

You can also copy a file into `config/blueprints/automation/` or `config/blueprints/script/` on your Home Assistant system.

## Repository layout

```text
blueprints/
├── automation/   # automation blueprints
└── script/       # script blueprints
```
