# The code of an Antragsmappe, version 1

The QR code holds plain text. The website writes it (`js/folder.js`), the app reads it. Change both together.

```
BH1;F=HA,KDU,KI*2;V=Amira;N=Beispiel;G=19900101;S=Musterweg;H=5;P=12345;O=Musterstadt;D=20270115
```

| Part | Meaning |
|---|---|
| `BH1` | Always first. Any other QR code is not a folder. A later version is `BH2` and so on; the app then asks for an update. |
| `F` | The forms, separated by commas. `KI*2` stands for two of them, up to 9, only for `WEP`, `KI` and `KIND`. |
| `V` `N` `G` | First name, last name, date of birth as `YYYYMMDD` |
| `S` `H` `P` `O` | Street, house number, postal code, city |
| `D` | Hand in by, as `YYYYMMDD` |

Form codes: `HA WBA ANE KDU EK VM WEP KI HG VE SV MEB BB UH1 UH2 UH3 KG1 KIND`

- UTF-8, error correction level M.
- Parts are separated by `;`. Only `F` is required. The order of the other parts doesn't matter.
- In a value, `%`, `;` and `=` are written as `%25`, `%3B` and `%3D`.
- A reader skips forms and keys it doesn't know.

## What never goes in
- IBAN, tax ID, health data, residence status. The person enters those in the app.
- Name, date of birth and address together with `MEB` (an illness) or `UH2` (a pregnancy). The code isn't encrypted: whoever photographs it can read it.

## For phones without a camera
The forms alone can be typed: `HA-KDU-2KI`. The number stands in front, because `UH2` is a form.
