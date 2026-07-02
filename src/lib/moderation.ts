export const bannedWords = [
  "pron",
  "porn", "pr0n", "p0rn", "sex", "s3x", "fuck", "f*ck", "f**k", "fck",
  "nude", "nudity", "naked", "prostitute", "prostitution", "escort",
  "rape", "incest", "abuse", "terror", "terrorism", "extremism", "bomb",
  "gun", "murder", "suicide", "selfharm", "self-harm", "drug", "narcotic",
  "illegal", "money laundering", "fraud", "scam", "hack", "phishing", "malware",
  "racist", "racism", "nigger", "nigga", "faggot", "hate", "violent", "crime",
  "trafficking", "animal abuse", "bitch", "slut", "whore", "cunt", "dick",
  "cock", "pussy", "vagina", "penis", "asshole", "shit", "bastard"
];

// Helper to check if a word is inappropriate (handles basic leetspeak by normalizing)
export function isSafeWord(text: string): boolean {
  if (!text) return true;
  
  let normalized = text.toLowerCase();
  
  // Basic leetspeak normalization
  normalized = normalized.replace(/0/g, 'o');
  normalized = normalized.replace(/3/g, 'e');
  normalized = normalized.replace(/1/g, 'i');
  normalized = normalized.replace(/4/g, 'a');
  normalized = normalized.replace(/5/g, 's');
  normalized = normalized.replace(/7/g, 't');
  normalized = normalized.replace(/8/g, 'b');
  normalized = normalized.replace(/\$/g, 's');
  normalized = normalized.replace(/@/g, 'a');
  normalized = normalized.replace(/\*/g, '');

  for (const word of bannedWords) {
    if (normalized.includes(word)) {
      return false;
    }
  }
  return true;
}
