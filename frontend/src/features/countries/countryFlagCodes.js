/**
 * @file ISO 3166-1 alpha-2 code of each country in the database, for its flag.
 *
 * The Countries table holds FAO area codes and names only, so this map links
 * each CountryID to the code that the flag-icons package names its flags by.
 * "China, mainland" (41) and "China" (351) share China's flag.
 */

/**
 * ISO code of each country, by CountryID.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const FLAG_CODE_BY_COUNTRY_ID = Object.freeze({
  1: "am", 2: "af", 3: "al", 4: "dz", 7: "ao", 8: "ag", 9: "ar", 10: "au", 11: "at", 12: "bs",
  13: "bh", 14: "bb", 16: "bd", 18: "bt", 19: "bo", 20: "bw", 21: "br", 23: "bz", 25: "sb", 27: "bg",
  28: "mm", 32: "cm", 33: "ca", 35: "cv", 38: "lk", 40: "cl", 41: "cn", 44: "co", 45: "km", 46: "cg",
  48: "cr", 49: "cu", 50: "cy", 52: "az", 54: "dk", 56: "do", 57: "by", 58: "ec", 59: "eg", 60: "sv",
  63: "ee", 66: "fj", 67: "fi", 68: "fr", 70: "pf", 72: "dj", 73: "ge", 74: "ga", 75: "gm", 79: "de",
  80: "ba", 81: "gh", 83: "ki", 84: "gr", 86: "gd", 89: "gt", 90: "gn", 91: "gy", 93: "ht", 95: "hn",
  96: "hk", 97: "hu", 98: "hr", 99: "is", 100: "in", 101: "id", 102: "ir", 103: "iq", 104: "ie", 105: "il",
  106: "it", 107: "ci", 108: "kz", 109: "jm", 112: "jo", 113: "kg", 114: "ke", 115: "kh", 116: "kp", 117: "kr",
  118: "kw", 119: "lv", 120: "la", 121: "lb", 122: "ls", 123: "lr", 124: "ly", 126: "lt", 127: "mh", 128: "mo",
  129: "mg", 130: "mw", 131: "my", 132: "mv", 134: "mt", 136: "mr", 137: "mu", 138: "mx", 141: "mn", 143: "ma",
  144: "mz", 145: "fm", 146: "md", 147: "na", 148: "nr", 149: "np", 150: "nl", 153: "nc", 154: "mk", 155: "vu",
  156: "nz", 157: "ni", 158: "ne", 159: "ng", 162: "no", 165: "pk", 166: "pa", 167: "cz", 168: "pg", 169: "py",
  170: "pe", 171: "ph", 173: "pl", 174: "pt", 175: "gw", 176: "tl", 179: "qa", 181: "zw", 183: "ro", 184: "rw",
  185: "ru", 188: "kn", 189: "lc", 191: "vc", 193: "st", 194: "sa", 195: "sn", 196: "sc", 197: "sl", 198: "si",
  199: "sk", 202: "za", 203: "es", 207: "sr", 208: "tj", 209: "sz", 210: "se", 211: "ch", 212: "sy", 213: "tm",
  215: "tz", 216: "th", 219: "to", 220: "tt", 221: "om", 222: "tn", 223: "tr", 225: "ae", 226: "ug", 227: "tv",
  229: "gb", 230: "ua", 231: "us", 233: "bf", 234: "uy", 235: "uz", 236: "ve", 237: "vn", 238: "et", 244: "ws",
  249: "ye", 250: "cd", 251: "zm", 255: "be", 256: "lu", 272: "rs", 273: "me", 351: "cn",
});

/**
 * Returns the flag code of a country.
 *
 * @param {string} countryId - The CountryID.
 * @returns {string | null} The ISO alpha-2 code, or null when the country has no known flag.
 */
export function findFlagCode(countryId) {
  return FLAG_CODE_BY_COUNTRY_ID[countryId] ?? null;
}
