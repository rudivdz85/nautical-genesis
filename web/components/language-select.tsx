import { field } from "./ui";

const LANGUAGES = ["english", "chinese", "japanese", "korean", "german", "french", "russian", "portuguese", "spanish", "italian"];

export function LanguageSelect() {
  return (
    <label className="block">Language
      <select name="language" defaultValue="english" className={`${field} mt-1 capitalize`}>{LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}</select>
    </label>
  );
}
