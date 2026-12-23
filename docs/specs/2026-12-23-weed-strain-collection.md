# Fictional strain collection

The collection gives Green Haze and the street dealer collectible stock.
These invented varieties use the existing game styles and small fictional
effect differences. See [substance research](../research/substances.md#2-cannabis-smoked-joint-vs-edible)
for the context of the base simulation.

| Variety       | Style  | Game effect relative to its base |
| ------------- | ------ | -------------------------------- |
| Mango Mosaic  | Hybrid | Slightly softer glow             |
| Sunlit Prism  | Sativa | Slightly subtler color lift      |
| Velvet Orbit  | Indica | Slightly lighter body effects    |
| Moonlit Linen | Hemp   | Slightly fainter glow            |

Each is available as a joint, vape or edible, using the existing method
prices and pouch limits. Their peak meters are a few percent lower than
their base styles. Onset, duration and body style follow their base.

Green Haze has all four in its named-strain menu. The dealer rotates four
items each day through the expanded menu. The gas counter and the friend's
daily gift keep their existing generic stock.

Buying the first item of a named variety discovers its collection entry.
Different methods of the same variety count once. Discoveries persist after
the items are used. The pouch lists discovered varieties and progress, even
when the last item has been used. There is no completion reward.

Pouch item IDs are still method plus strain (for example,
`joint-mango-mosaic`). The save's `strainCollection` array stores unique
named IDs in catalog order. Older saves start with an empty collection and
keep their existing item IDs. Invalid IDs and duplicates are discarded.
All shops, the pouch, collection display and dose use follow the existing
18+ gate. Saves retain inventory and discoveries when loaded at 13+.
