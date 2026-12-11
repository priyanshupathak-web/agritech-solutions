# -*- coding: utf-8 -*-
"""Splice the nine translated language blocks into i18n.js in place of the
//__MORE_LANGUAGES__ placeholder, fix a few typos, and normalise to CRLF."""
import io

CRLF = '\r\n'
PARTS = ['_L_hi_mr.js', '_L_bn_pa.js', '_L_gu_ta.js', '_L_te_kn.js', '_L_ur.js']

report = []

main = open('i18n.js', 'rb').read().decode('utf-8').replace('\r\n', '\n')

blocks = []
for p in PARTS:
    body = open(p, 'rb').read().decode('utf-8').replace('\r\n', '\n')
    blocks.append(body.strip('\n'))
    report.append('read %-16s %d bytes' % (p, len(body)))

spliced = '\n\n'.join(blocks)

PLACEHOLDER = '    //__MORE_LANGUAGES__'
if main.count(PLACEHOLDER) != 1:
    report.append('FAIL placeholder not found exactly once (%d)' % main.count(PLACEHOLDER))
else:
    main = main.replace(PLACEHOLDER, spliced)
    report.append('ok   spliced 9 language blocks into DICT')

# --- targeted typo fixes -----------------------------------------------------
FIXES = [
    # gu: "શુષ્ક સીમાંત" (dry marginal) -> plain marginal
    ('"ksp.size.marginal": "શુષ્ક સીમાંત (1 હેક્ટરથી ઓછું)"',
     '"ksp.size.marginal": "સીમાંત (1 હેક્ટરથી ઓછું)"'),
    # ur: stray English word + awkward phrasing
    ('"mandi.pill": "AGMARKNET لائیو Rates اور موسم"',
     '"mandi.pill": "AGMARKNET لائیو شرحیں اور موسم"'),
    ('"footer.developedBy": "پریانشو پاٹھک کی تیار کردہ"',
     '"footer.developedBy": "پریانشو پاٹھک نے تیار کیا"'),
]
for old, new in FIXES:
    n = main.count(old)
    if n == 1:
        main = main.replace(old, new)
        report.append('ok   fixed: %s' % old[:46])
    else:
        report.append('note %-42s (matched %d)' % (old[:42], n))

open('i18n.js', 'wb').write(main.replace('\n', CRLF).encode('utf-8'))
report.append('ok   wrote i18n.js as CRLF')

for p in PARTS:
    import os
    try:
        os.remove(p)
    except OSError:
        pass

open('_assemble_report.txt', 'wb').write((CRLF.join(report) + CRLF).encode('utf-8'))
