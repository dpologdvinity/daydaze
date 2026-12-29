# shops/espresso

Espresso Lab's barista shift.

- [`BaristaPanel.tsx`](BaristaPanel.tsx): the shared order panel bound to the
  `ESPRESSO` menu, with a module-level session so a shift survives the panel
  closing.

The room itself is [`../EspressoLab.tsx`](../EspressoLab.tsx), built on
[`../food/wave3`](../food/wave3/README.md); its fit-out lives in that file.
