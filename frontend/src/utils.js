class Utils {
  static cleanCapitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  }

  static componentsBetterText(str) {
    const entries = str.split(', ');
    // 2. Group directories by language
    const groups = {};
    entries.forEach(entry => {
      const match = entry.match(/^(.+?) \((.+)\)$/);
      if (match) {
        const [, lang, dir] = match;
        if (!groups[lang]) groups[lang] = [];
        groups[lang].push(dir);
      }
    });
    // 3. Build the final object: language -> joined directories (no spaces)
    const result = {};
    for (const [lang, dirs] of Object.entries(groups)) {
      result[lang] = dirs.join(', ');
    }
    return result;
  }
}

export default Utils