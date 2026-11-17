# Architecture patterns

The names the Goose health report's candidate cards use. A card cites one `id`. Each entry: the lesson in one line, an ELI5, and where the idea comes from. The learned list (AV-110) reads this file.

| id | Name | Lesson | ELI5 | Source |
|---|---|---|---|---|
| `shallow-module` | Shallow module | A module whose interface is as big as what it hides costs more to learn than it saves. | A box with so many buttons you may as well do the job yourself. | Ousterhout, *A Philosophy of Software Design*, ch. 4 |
| `scattered-concept` | Scattered concept | One idea spread over many files means every change to it touches all of them. | Your socks are in five drawers, so getting dressed takes forever. | Ousterhout ch. 5 (information leakage); Pocock, codebase-design skill |
| `leaky-seam` | Leaky seam | When callers must know how a module works inside, the seam between them is not doing its job. | The kitchen hatch is so small the waiter has to come in and cook. | Parnas, "On the Criteria To Be Used in Decomposing Systems into Modules" (1972) |
| `pass-through` | Pass-through layer | A layer that only forwards calls adds a hop and hides nothing. | A messenger who just repeats what you said to the person next to you. | Ousterhout ch. 7 (pass-through methods) |
| `untested-core` | Untested core | Code many things depend on, with no test that can fail, makes every change a guess. | The bridge everyone drives over has never had a safety check. | Feathers, *Working Effectively with Legacy Code*, ch. 2 |
| `god-file` | God file | One file that owns many unrelated jobs grows until nobody can change it safely. | One drawer holding the cutlery, the batteries and the passports. | Riel, *Object-Oriented Design Heuristics*, heuristic 3.2 |

A candidate that fits none: the closest one, with a card note `pattern: closest fit`. Add a pattern here only with an owner's yes.

## Why it hurts

The longer why, shown in each recommendation card's "Explain like I'm 5" fold under the card's own sentences about its files.

- `shallow-module`: Every caller has to learn the module's whole interface, so the cost of using it is paid again at each call site. Because the interface carries as much as the implementation, tests written against it pin details rather than behaviour and break on every refactor. The deletion test shows it: remove the module and the callers barely grow.
- `scattered-concept`: The rule has no single home, so a change means finding every copy, and the copy you miss becomes the bug. Each file holds a slightly different version, so tests on one file prove nothing about the others. Giving the concept one module buys locality: the next change is one edit and one test.
- `leaky-seam`: Callers depend on details the module was meant to hide, so changing the inside breaks the outside. The seam cannot take a second adapter (another agent source, a test fake) without every caller changing too. Moving the leaked knowledge behind the interface lets the seam do its job and gives tests one surface to cross.
- `pass-through`: The layer adds a file to open, a name to learn and a hop to trace, and hides nothing in return. Its tests only check that a call was forwarded, which cannot fail in a useful way. Folding it into its caller or its callee deepens one of them and removes a seam nothing varies across.
- `untested-core`: Many modules lean on this code, so a mistake here spreads to all of them, and nothing fails until a person notices. Without a test that can fail, every change is checked by eye, so people stop changing it and work grows around it instead. A test at its interface turns the guess into a red or green answer.
- `god-file`: Unrelated jobs share one file, so every change to one job risks the others and every session edits the same lines. It tops the hot spots because everything passes through it, which also makes merges and reviews slow. Splitting it by job gives each job its own module, its own tests and its own reason to change.
