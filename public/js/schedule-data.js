/**
 * Toronto Island Ferry — Schedule Data
 *
 * IMPORTANT: These times are based on the City of Toronto's published schedule.
 * Always verify current times at:
 * https://www.toronto.ca/explore-enjoy/parks-recreation/toronto-island-park/toronto-island-ferry-service/
 *
 * Last updated: 2024
 */

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const ROUTES = {
  ward: {
    id: 'ward',
    name: "Ward's Island",
    short: "Ward's",
    color: '#1565c0',
    yearRound: true,
    crossing: 15,
  },
  hanlan: {
    id: 'hanlan',
    name: "Hanlan's Point",
    short: "Hanlan's",
    color: '#2e7d32',
    yearRound: false,
    crossing: 10,
    seasonStart: { month: 3, day: 15 },
    seasonEnd:   { month: 9, day: 15 },
  },
  centre: {
    id: 'centre',
    name: 'Centre Island',
    short: 'Centre',
    color: '#e65100',
    yearRound: false,
    crossing: 13,
    // 0-indexed months (4 = May, 9 = October)
    seasonStart: { month: 3, day: 15 },
    seasonEnd:   { month: 9, day: 15 },
  },
};

/**
 * Schedule structure:
 *   SCHEDULE[routeId]['city' | 'island'] = string[] of "HH:MM" (24h)
 *
 * 'city'   = departures from Jack Layton Ferry Terminal → island
 * 'island' = departures from island dock → city
 */
const SCHEDULE = {
  ward: {
    city: [
      '6:30','7:00','7:30','8:15','9:00',
      '9:30','10:30','11:30','12:00','12:30',
      '13:30','14:00','14:30','15:30','16:00',
      '16:30','17:30','18:00','18:30','19:30',
      '20:30','21:30','22:30','23:00','23:30',
    ],
    island: [
      '6:45','7:15','7:45','8:30','9:15',
      '9:45','10:45','11:45','12:15','12:45',
      '13:45','14:15','14:45','15:45','16:15',
      '16:45','17:45','18:15','18:45','19:45',
      '20:45','21:45','22:45','23:15','23:45',
    ],
  },

  hanlan: {
    city: [
      '07:00','08:00','09:00','10:30',
      '12:00','13:30','15:00','16:00','17:00',
      '18:00','19:00','20:00','21:00','22:00',
    ],
    island: [
      '07:15','08:15','09:20','11:00',
      '12:25','14:00','15:25','16:25','17:25',
      '18:25','19:25','20:25','21:25','22:25',
    ],
  },

  centre: {
    city: [
      '10:00','10:30','11:00','11:30',
      '12:00','12:30','13:00','13:30',
      '14:00','14:30','15:00','15:30',
      '16:00','16:30','17:00','17:30',
      '18:00','18:30','19:00','19:30','20:00',
    ],
    island: [
      '10:20','10:50','11:20','11:50',
      '12:20','12:50','13:20','13:50',
      '14:20','14:50','15:20','15:50',
      '16:20','16:50','17:20','17:50',
      '18:20','18:50','19:20','19:50','20:20',
    ],
  },
};

/**
 * Active service alerts. Populate when there are disruptions.
 * type: 'info' | 'warning' | 'danger'
 */
const ALERTS = [
  // Example:
  // {
  //   type: 'warning',
  //   title: 'Reduced Service — Centre Island',
  //   message: 'Due to high winds, Centre Island ferry is running on a reduced schedule until further notice.',
  // },
];
