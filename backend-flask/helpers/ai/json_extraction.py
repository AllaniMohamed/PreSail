import json
import re
from json_repair import repair_json
from .report_schema import REQUIRED_KEYS

def _find_balanced_json(text: str) -> str | None:
    """
    Return the substring from the first '{' to its matching closing '}',
    tracking string literals/escapes so braces inside strings don't count.
    Used to trim trailing prose before handing text to the repair parser.
    """
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return text[start:i + 1]
    # Never balanced (truncated output) -> return from first '{' onward so the
    # repair parser can still attempt to close it.
    return text[start:]


def extract_json_object(text: str) -> dict:
    """
    Robustly extract the Preflight report JSON from Gemma output.

    Gemma frequently emits *slightly broken* JSON: trailing commas, duplicate
    keys, a missing opening brace inside a list, smart quotes, or output that
    gets truncated at the token limit. We:
      1. strip markdown fences,
      2. isolate the outermost {...} block,
      3. parse it with json_repair (tolerant), falling back to strict json,
      4. as a last resort, scan '{' positions right-to-left with strict json.
    """
    # 1. Strip markdown fences
    text = re.sub(r"```json", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()

    if "{" not in text:
        raise ValueError(
            f"Gemma response contains no JSON object. "
            f"Response start: {text[:400]!r}"
        )

    required = set(REQUIRED_KEYS.keys())

    # 2. Tolerant parse (handles trailing commas, dup keys, missing brace,
    #    surrounding prose, smart quotes, truncated output, etc.).
    #    json_repair already strips leading/trailing prose, so feed it the
    #    whole text first; only fall back to a trimmed candidate if needed.
    for candidate in (text, _find_balanced_json(text) or text):
        try:
            obj = repair_json(candidate, return_objects=True)
        except Exception:
            continue
        if isinstance(obj, dict) and len(required & obj.keys()) >= 3:
            return obj
        # repair_json sometimes wraps content in a list -> unwrap
        if isinstance(obj, list):
            for el in obj:
                if isinstance(el, dict) and len(required & el.keys()) >= 3:
                    return el

    # 3. Strict fallback: scan right-to-left, the real object is always last
    decoder = json.JSONDecoder()
    positions = [i for i, ch in enumerate(text) if ch == "{"]
    last_error = None
    for pos in reversed(positions):
        try:
            obj, _ = decoder.raw_decode(text, pos)
        except json.JSONDecodeError as e:
            last_error = e
            continue
        if isinstance(obj, dict) and len(required & obj.keys()) >= 3:
            return obj

    raise ValueError(
        f"No valid report JSON found in Gemma response. "
        f"Last parse error: {last_error}. "
        f"Response start: {text[:600]!r}"
    )