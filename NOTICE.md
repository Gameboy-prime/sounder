# Third-party notices

Sounder bundles the following third-party fonts and data files. Each is listed with its source and licence.

---

## Fonts

### Atkinson Hyperlegible

- **Source:** Braille Institute of America — <https://brailleinstitute.org/freefont>
- **Package:** `@fontsource/atkinson-hyperlegible`
- **Licence:** [Atkinson Hyperlegible Font Licence 1.0](https://brailleinstitute.org/wp-content/uploads/2020/11/Atkinson-Hyperlegible-Font-License-2020-1104.pdf)
- **Use in Sounder:** Body text, message display, controls — chosen for low-vision legibility.

### IBM Plex Mono

- **Source:** IBM — <https://github.com/IBM/plex>
- **Package:** `@fontsource/ibm-plex-mono`
- **Licence:** [SIL Open Font Licence 1.1](https://opensource.org/licenses/OFL-1.1)
- **Use in Sounder:** Paper tape, code hints, Morse tree labels.

### Fraunces

- **Source:** Undercase Type — <https://github.com/undercasetype/Fraunces>
- **Package:** `@fontsource/fraunces`
- **Licence:** [SIL Open Font Licence 1.1](https://opensource.org/licenses/OFL-1.1)
- **Use in Sounder:** Screen titles only.

---

## Data files

No third-party data files have been bundled yet. When a word list, shorthand dictionary or other data file is added, it will be recorded here with its source and licence before being committed.

---

## Runtime dependencies

All runtime dependencies are listed in `package.json`. Each has a licence compatible with the MIT licence of this project. A full dependency licence report can be generated with:

```
npx license-checker --production --summary
```
