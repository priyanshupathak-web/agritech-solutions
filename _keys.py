# -*- coding: utf-8 -*-
"""Compare the keys the site uses with the keys each language defines.
Handles both "key": and 'key': quoting."""
import re

PAGES = ['index.html', 'ksp/index.html', 'mandi.html']
ATTRS = ['data-i18n', 'data-i18n-placeholder', 'data-i18n-title', 'data-i18n-aria-label']
CODES = ['en', 'hi', 'mr', 'bn', 'pa', 'gu', 'ta', 'te', 'kn', 'ur']

used = set()
for page in PAGES:
    html = open(page, 'rb').read().decode('utf-8')
    for attr in ATTRS:
        used.update(re.findall(r'%s="([^"]+)"' % re.escape(attr), html))

i18n = open('i18n.js', 'rb').read().decode('utf-8')

# each language block is  <code>: {  ...  },  at 4-space indent
defined = {}
for code in CODES:
    m = re.search(r'\n    %s: \{(.*?)\n    \}' % code, i18n, re.S)
    if not m:
        defined[code] = set()
        continue
    defined[code] = set(re.findall(r'^\s*["\']([\w.]+)["\']\s*:', m.group(1), re.M))

lines = []
lines.append('keys used in markup   : %d' % len(used))
lines.append('placeholder left in   : %s' % ('YES' if '__MORE_LANGUAGES__' in i18n else 'no'))
lines.append('')
for code in CODES:
    keys = defined[code]
    missing = sorted(used - keys)
    lines.append('%-3s defines %3d keys   missing %3d %s'
                 % (code, len(keys), len(missing),
                    '' if not missing else '<-- ' + ', '.join(missing[:6])))

# every language must match English's key set exactly
base = defined.get('en', set())
lines.append('')
for code in CODES:
    if code == 'en':
        continue
    gap = sorted(base - defined[code])
    extra = sorted(defined[code] - base)
    if gap or extra:
        lines.append('MISMATCH %s: missing %d %s | extra %d %s'
                     % (code, len(gap), gap[:5], len(extra), extra[:5]))

open('_keys.txt', 'wb').write(('\r\n'.join(lines) + '\r\n').encode('utf-8'))
