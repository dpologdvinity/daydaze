# art/lib/blender/recipes/

Tested bpy recipes (wood, metal, leather, masonry, car paint, glass, plastic, skin, hard surface, architecture, lighting and more), each a function that builds a believable material or form.

Used through the `blender-recipes` skill. Import with `from recipes import wood`.

## Files

- `common.py`: shared helpers
- `preview.py, compare_refs.py`: flat previews and photo comparison
- `test_recipes.py`: builds every recipe, renders a preview and asserts sanity
