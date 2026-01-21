// API Response Types for dict.minhqnd.com

export interface DictionaryResponse {
  exists: boolean;
  word?: string;
  results?: LanguageResult[];
}

export interface LanguageResult {
  lang_code: string;
  lang_name: string;
  audio?: string;
  meanings: Meaning[];
  pronunciations?: Pronunciation[];
  translations?: Translation[];
  relations?: Relation[];
}

export interface Meaning {
  definition: string;
  definition_lang: string;
  example?: string;
  pos: string;
  sub_pos?: string;
  source: string;
  links?: string[];
}

export interface Pronunciation {
  ipa: string;
  region: string;
}

export interface Translation {
  lang_code: string;
  translation: string;
  lang_name: string;
}

export interface Relation {
  related_word: string;
  relation_type: string;
}
