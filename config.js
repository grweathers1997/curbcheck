// Runtime config. Leave ANALYTICS_URL empty to send nothing.
// To measure usage, create a free GoatCounter site and set e.g.
//   ANALYTICS_URL: 'https://curbcheck.goatcounter.com/count'
window.CURBCHECK_CONFIG = {
  ANALYTICS_URL: '',
  OAKLAND_LAYER:
    'https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/OaklandDayRouteSweepingSegments/FeatureServer/0',
  BERKELEY_DATA: 'data/berkeley.json',
  GEOCODER: 'https://nominatim.openstreetmap.org',
};
