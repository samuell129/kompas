# Czech and Slovak words still in the Kompas UI (22 Dec 2026)

Translated on 22 Dec: Money, God, Travel, Health & Fitness, Food, Interesting, Entertainment. Values already saved
in the files (Money categories, song pace, place types, statuses) stay Czech there; the screens show them in English.

## Kept Czech on purpose
| Czech | Why | File |
|---|---|---|
| Rule words: lékárna, nájem, školka… | they are matched against the bank's Czech texts | src/money/moneyModel.ts (DEFAULT_RULES) |
| Kč | the currency | src/money |
| České Budějovice, Hradec Králové, Karlovy Vary… | town names with no common English form | src/collections/TravelMap.tsx |
| ŠUMAVA, JESENÍKY | region examples, real place names | src/collections/TravelScreen.tsx, itemLayouts.ts |
| Kristina | a name, a recipe category | src/collections/collectionsModel.ts |

## Calendar holidays (src/calendar/holidays.ts)
Czech, always: Den obnovy samostatného českého státu, Svátek práce, Den vítězství, Cyril a Metoděj, Jan Hus, Den české státnosti, Vznik samostatného československého státu, Den boje za svobodu a demokracii, Štědrý den, 1. svátek vánoční, 2. svátek vánoční, Velký pátek, Velikonoční pondělí (lines 33-43, 71-72).
Slovak (Slovak calendar): Deň vzniku Slovenskej republiky, Zjavenie Pána, Sviatok práce, Sviatok svätého Cyrila a Metoda, Výročie SNP, Sviatok všetkých svätých, Štedrý deň, Prvý / Druhý sviatok vianočný, Deň víťazstva nad fašizmom, Sedembolestná Panna Mária (lines 48-58).

## Reviews (src/reviews/reviews.ts)
| Czech | English | Where |
|---|---|---|
| Co se povedlo; Co bylo těžké; Za co jsem vděčný | what went well; what was hard; grateful for | Week review fields (15-17) |
| Lekce | lessons | Month review (21) |
| Fokus na příští týden; Cíle na další měsíc; Fokus | focus next week; goals next month | checklist headings (34-37) |

## Settings (defaults)
| Czech | English | Where | File |
|---|---|---|---|
| 6 journal questions (Co se dnes stalo…, Jak jsem se dnes cítil…, Co mi udělalo radost…, Za co jsem vděčný, Co jsem se dnes naučil, Co chci zítra udělat jinak…) | daily journal prompts | Settings > Journal questions, daily note | src/settings/sharedSettings.ts:145-150 |
| Zinek, Železo, Kreatin | zinc, iron, creatine | Settings > Vitamins | sharedSettings.ts:152 |
| běh, plavání, jóga | running, swimming, yoga | Settings > Fitness | sharedSettings.ts:155, fitness/fitnessStats.ts:11 |
| Čeština, Slovenčina + 8 translation names (Český studijní překlad, Bible kralická…) | Czech, Slovak, Bible translations | Settings > Bible translation | src/settings/bibleTranslations.ts:7-18 |
