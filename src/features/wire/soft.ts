// The Wire carries news and findings. Entertainment, listings and opinion about the subject are not news about it:
// a TV episode about a 1974 sighting, a film called "UAP", a book in a guide series. The newsroom marks these off-topic
// when it writes them (brief-writer TOPIC rule); this catches the ones written before that rule, everywhere a list
// of Wire stories is shown. Words are matched whole, so "Project Blue Book" and "a series of sightings" stay.
const SOFT_TITLE = /\b(essay|opinion|op-ed|column|film|films|movie|movies|thriller|sci-fi|tv|television|episode|episodes|documentary|docuseries|tv series|podcast|streaming|trailer|premiere|box office|imdb|celebrity|spielberg|horoscope|astrology|tickets?|festival|novel|for dummies|listing)\b/i;

/** True when a headline reads as entertainment, a listing or opinion rather than news. */
export const isSoft = (title: string) => SOFT_TITLE.test(title);
