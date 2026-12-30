# money-tracker

Shows credited and debited money from bank emails, using Google sign-in (read-only Gmail).
See [SETUP.md](SETUP.md).

## Share prices

Once a day after the market closes, a GitHub Action writes `prices.json` with the closing price of every share on BSE, and `history.json` with the month-end prices used by the graph. A stock entry with a share symbol is valued as quantity times that price. After buying or selling, change the quantity and the amount put in.

After changing any `.js` file, run `python3 scripts/stamp.py` before pushing.
