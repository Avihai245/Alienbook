// The pool of the Daily Signal: true events, told without their date. `r` ones are in our own Record (the date is its key
// there, so the year and the page come from the Record itself); the others are well-known moments from space and film, so
// that someone new to the subject has something to hold on to. Never write a year or a decade into `text`.
import { TIMELINE } from "@/features/atlas/timeline";
import { timelineSlug } from "@/features/briefs/slug";

export type SignalEvent = { id: string; text: string; year: number; href: string; known: boolean };

const RECORD: [date: string, text: string][] = [
  ["1561-04-14", "A printer in Nuremberg shows globes and crosses fighting in the morning sky"],
  ["1566-07-27", "A printed sheet in Basel shows black and red spheres over the city"],
  ["1896-11-17", "A light over Sacramento starts the \"mystery airship\" stories"],
  ["1919", "Charles Fort publishes The Book of the Damned"],
  ["1938-10-30", "Orson Welles reads The War of the Worlds on the radio as if it were news"],
  ["1942-02-25", "Guns in Los Angeles fire all night at something nobody could find"],
  ["1944-11-27", "Night fighter crews over Germany report \"foo fighters\""],
  ["1947-07-08", "Roswell Army Air Field announces it has a \"flying disc\""],
  ["1952-07-19", "Radar in Washington D.C. tracks unknown objects near the capital"],
  ["1961-09-19", "Betty and Barney Hill drive home at night and later report an abduction"],
  ["1966-04-06", "Pupils at a school in Westall, Melbourne report an object landing nearby"],
  ["1967-10-04", "A lit object goes into the sea at Shag Harbour, Nova Scotia"],
  ["1969-12-17", "The US Air Force closes Project Blue Book"],
  ["1976-09-19", "Fighter jets chase an unknown object over Tehran"],
  ["1978-12-16", "A UN committee backs Grenada's call for national UFO research"],
  ["1980-12-26", "US airmen report lights in Rendlesham Forest, England"],
  ["1983", "Scientists begin measuring the lights of Hessdalen, a valley in Norway"],
  ["1986-05-19", "Brazil sends five fighter jets after objects on radar in one night"],
  ["1989-11-29", "Belgium's wave of triangle sightings begins"],
  ["1994-09-16", "Children at Ariel School, Zimbabwe say something landed by their playground"],
  ["1997-03-13", "Thousands of people see the Phoenix Lights"],
  ["2004-11-14", "Navy pilots from the USS Nimitz meet the \"Tic Tac\""],
  ["2007-03", "France puts its official UFO archive online"],
  ["2009-11", "Britain closes its official UFO desk and hotline"],
  ["2013-10-18", "Peru's Air Force reopens its office for unexplained sightings"],
  ["2015-01-21", "Navy pilots film the objects known as GIMBAL and GOFAST"],
  ["2017-12-16", "The New York Times reveals the Pentagon's secret UFO program"],
  ["2020-04-27", "The Pentagon officially releases three Navy videos"],
  ["2023-07-26", "David Grusch testifies about UFOs under oath in Congress"],
  ["2026-05-08", "The US opens a public website for its UFO files"],
];
const KNOWN: [year: number, text: string, wiki: string][] = [
  [1898, "H. G. Wells publishes The War of the Worlds as a book", "The_War_of_the_Worlds"],
  [1902, "A Trip to the Moon, the first famous space film, opens", "A_Trip_to_the_Moon"],
  [1930, "Pluto is discovered", "Pluto"],
  [1951, "The film The Day the Earth Stood Still opens", "The_Day_the_Earth_Stood_Still"],
  [1957, "Sputnik, the first satellite, goes into orbit", "Sputnik_1"],
  [1961, "Yuri Gagarin becomes the first human in space", "Yuri_Gagarin"],
  [1963, "Valentina Tereshkova becomes the first woman in space", "Valentina_Tereshkova"],
  [1966, "The first episode of Star Trek is shown on TV", "Star_Trek:_The_Original_Series"],
  [1969, "Apollo 11: humans walk on the Moon", "Apollo_11"],
  [1972, "Pioneer 10 leaves Earth with a message for anyone who finds it", "Pioneer_10"],
  [1974, "The Arecibo telescope sends a message to the stars", "Arecibo_message"],
  [1977, "The Wow! signal is picked up from space", "Wow!_signal"],
  [1979, "The film Alien opens", "Alien_(film)"],
  [1982, "E.T. opens in cinemas", "E.T._the_Extra-Terrestrial"],
  [1990, "The Hubble Space Telescope is launched", "Hubble_Space_Telescope"],
  [1993, "The first episode of The X-Files is shown on TV", "The_X-Files"],
  [1995, "The first planet around a star like our Sun is announced", "51_Pegasi_b"],
  [2000, "The first crew moves into the International Space Station", "International_Space_Station"],
  [2007, "The first iPhone goes on sale", "IPhone_(1st_generation)"],
  [2012, "The Curiosity rover lands on Mars", "Curiosity_(rover)"],
  [2015, "New Horizons flies past Pluto", "New_Horizons"],
  [2019, "The first picture of a black hole is shown", "Messier_87"],
  [2021, "The James Webb Space Telescope is launched", "James_Webb_Space_Telescope"],
  [2023, "India lands near the south pole of the Moon", "Chandrayaan-3"],
];

const byDate = new Map(TIMELINE.map((e) => [e.date, e]));
export const EVENTS: SignalEvent[] = [
  ...RECORD.flatMap(([date, text]) => { const e = byDate.get(date); return e ? [{ id: `r${date}`, text, year: e.year, href: `/atlas/timeline/${timelineSlug(e)}`, known: false }] : []; }),
  ...KNOWN.map(([year, text, wiki]) => ({ id: `k${wiki}`, text, year, href: `https://en.wikipedia.org/wiki/${wiki}`, known: true })),
];
export const RECORD_DATES = RECORD.map(([d]) => d);
