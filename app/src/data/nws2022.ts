// The real National Weather Service Cleveland bulletins for Cuyahoga County (OHZ011)
// during the December 2022 storm, excerpted from the archived products. Times are local
// (EST). Source: Iowa Environmental Mesonet NWS text archive (public domain NWS products).
import type {Alert} from '../core/weather.ts';

export type Bulletin = {
  productId: string;
  issued: string; // local ISO minute
  headline: string;
  events: Array<{event: string; from: string; until: string}>; // local ISO minutes
  what: string;
  impacts: string;
  details?: string;
};

const IEM = 'https://mesonet.agron.iastate.edu/p.php?pid=';

export const NWS_2022: Bulletin[] = [
  {
    productId: '202212210908-KCLE-WWUS41-WSWCLE',
    issued: '2022-12-21T04:08',
    headline: 'Winter Storm Watch in effect from late Thursday night through Sunday morning',
    events: [{event: 'Winter Storm Watch', from: '2022-12-23T02:00', until: '2022-12-25T10:00'}],
    what: 'Multi-hazard winter storm with a combination of strong winds, very cold temperatures, snow, and blowing snow possible. Winds could gust as high as 60 mph. Wind chill values could be as low as 25 below zero.',
    impacts: 'Travel could be very difficult to impossible. The hazardous conditions could severely impact the Friday morning commute and any holiday travel.',
  },
  {
    productId: '202212212106-KCLE-WWUS41-WSWCLE',
    issued: '2022-12-21T16:06',
    headline: 'Winter Storm Warning in effect from 1 AM Friday to 10 AM EST Saturday',
    events: [{event: 'Winter Storm Warning', from: '2022-12-23T01:00', until: '2022-12-24T10:00'}],
    what: 'Multi-hazard winter storm with a combination of strong winds, very cold temperatures, snow, and blowing snow expected. Total snow accumulations of 3 to 6 inches. Winds gusting as high as 60 mph.',
    impacts: 'Travel could be very difficult. Areas of blowing snow could significantly reduce visibility. Strong winds could cause tree damage.',
    details: 'This front will bring a sharp temperature drop over a matter of a few hours, where temperatures above freezing will drop to the single digits by Friday afternoon. A flash freeze is possible with this occurrence.',
  },
  {
    productId: '202212220900-KCLE-WWUS41-WSWCLE',
    issued: '2022-12-22T04:00',
    headline: 'Winter Storm Warning remains in effect; Wind Chill Warning from 4 AM Friday to 10 AM EST Saturday',
    events: [
      {event: 'Winter Storm Warning', from: '2022-12-23T01:00', until: '2022-12-24T10:00'},
      {event: 'Wind Chill Warning', from: '2022-12-23T04:00', until: '2022-12-24T10:00'},
    ],
    what: 'Total snow accumulations of 4 to 6 inches. Winds gusting as high as 65 mph. Dangerously cold wind chills expected. Wind chills as low as 30 below zero.',
    impacts: 'Plan on slippery road conditions. Widespread blowing snow could significantly reduce visibility. The cold wind chills could cause frostbite on exposed skin in as little as 30 minutes.',
    details: 'A window of brief intense snowfall is expected with a cold front between 1 AM and 5 AM Friday morning. This front also brings a sharp temperature drop over a matter of a couple hours.',
  },
  {
    productId: '202212231425-KCLE-WWUS41-WSWCLE',
    issued: '2022-12-23T09:25',
    headline: 'Blizzard Warning in effect until 4 AM EST Saturday; Wind Chill Warning remains in effect',
    events: [
      {event: 'Blizzard Warning', from: '2022-12-23T09:25', until: '2022-12-24T04:00'},
      {event: 'Wind Chill Warning', from: '2022-12-23T04:00', until: '2022-12-24T10:00'},
    ],
    what: 'Blizzard conditions occurring. Additional snow accumulations of 2 to 4 inches. Winds gusting as high as 60 mph. Wind chills as low as 30 below zero.',
    impacts: 'Plan on slippery road conditions. Areas of blowing snow could significantly reduce visibility. The cold wind chills could cause frostbite on exposed skin in as little as 30 minutes.',
    details: 'Multiple observations in northeast Ohio and northwest Pennsylvania have reported near-zero visibilities.',
  },
  {
    productId: '202212241139-KCLE-WWUS41-WSWCLE',
    issued: '2022-12-24T06:39',
    headline: 'Winter Weather Advisory until 1 PM; Wind Chill Advisory from 10 AM to noon EST Sunday',
    events: [
      {event: 'Wind Chill Warning', from: '2022-12-23T04:00', until: '2022-12-24T10:00'},
      {event: 'Winter Weather Advisory', from: '2022-12-24T06:39', until: '2022-12-24T13:00'},
      {event: 'Wind Chill Advisory', from: '2022-12-24T10:00', until: '2022-12-25T12:00'},
    ],
    what: 'Additional snow accumulations of up to one inch. Winds gusting as high as 50 mph causing blowing and drifting snow. Wind chills as low as 10 to 20 below zero.',
    impacts: 'Plan on slippery road conditions. Patchy blowing snow could significantly reduce visibility. The cold wind chills could cause frostbite on exposed skin in as little as 30 minutes.',
  },
];

/**
 * The bulletin people would have been reading at `now`: the latest one already issued,
 * as long as at least one of its alerts has not expired. Shown as NWS alerts in the replay.
 */
export function bulletinAt(now: string, bulletins: Bulletin[] = NWS_2022): Bulletin | null {
  const issued = bulletins.filter((b) => b.issued <= now);
  const latest = issued[issued.length - 1];
  if (!latest) return null;
  return latest.events.some((e) => e.until > now) ? latest : null;
}

/** The same bulletin in the shape the live NWS alert banner uses. */
export function replayAlerts(now: string): Alert[] {
  const b = bulletinAt(now);
  if (!b) return [];
  const live = b.events.filter((e) => e.until > now);
  return live.map((e, i) => ({
    id: `${b.productId}-${i}`,
    event: e.from > now ? `${e.event} (starts later)` : e.event,
    severity: e.event.includes('Warning') ? 'Severe' : 'Moderate',
    headline: b.headline,
    description: [b.what, b.details].filter(Boolean).join('\n\n'),
    instruction: b.impacts,
    onset: e.from,
    ends: e.until,
    url: `${IEM}${b.productId}`,
    issued: b.issued,
  }));
}
