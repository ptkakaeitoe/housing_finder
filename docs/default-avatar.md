# Default account avatar

`src/components/Avatar.jsx` draws a small illustrated person in SVG: face with eyes and a
smile, hair, skin tone, shirt and a pastel background. It is used in account navigation,
profiles, account management and the listing's "Listed by" block.

Each part is chosen from a fixed palette using a hash of the `seed` prop, which callers set
to the account id. The same person therefore looks the same on every page, and different
people look different. With no seed (signed-out states) a fixed default look is used.

Palettes (edit the arrays at the top of the component):
- Backgrounds: six light pastels.
- Shirts: six saturated colours.
- Skin: six tones, each with a darker shade for neck and ears.
- Hair: six colours and six styles (short, long, bun, curly, side part, buzz).
