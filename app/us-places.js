// Places a document can be issued by, as places-API keys (commons core/keys.js): the United
// States for federal documents, then each state, DC and territory as state:US-XX. Names are
// shown; keys are stored (PersonDocuments.IssuingPlaceKey).

const LIST = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|AS American Samoa|GU Guam|MP Northern Mariana Islands|PR Puerto Rico|VI U.S. Virgin Islands';

/** @type {{ key: string, name: string }[]} */
export const ISSUERS = [{ key: 'country:US', name: 'United States' }, ...LIST.split('|').map((s) => ({ key: `state:US-${s.slice(0, 2)}`, name: s.slice(3) }))];
const BY_KEY = Object.fromEntries(ISSUERS.map((p) => [p.key, p.name]));

/** A place key's name, or the key itself for one this list doesn't hold. @param {string | null | undefined} key */
export const issuerName = (key) => (key ? BY_KEY[key] ?? key : '');
