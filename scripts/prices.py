"""Writes prices.json: the latest closing price of every share on BSE, from the exchange's daily file.
It lists the whole market, so it says nothing about what anyone owns."""
import csv, datetime, io, json, urllib.request

URL = "https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_{}_F_0000.CSV"
HEAD = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64)", "Referer": "https://www.bseindia.com/"}

def closes(day):
    req = urllib.request.Request(URL.format(day.strftime("%Y%m%d")), headers=HEAD)
    text = urllib.request.urlopen(req, timeout=60).read().decode("utf-8-sig")
    prices, prev = {}, {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            price = float(row["ClsPric"])
        except (KeyError, ValueError):
            continue
        if price > 0 and row.get("TckrSymb"):
            symbol = row["TckrSymb"].strip().upper()
            prices[symbol] = price
            try:
                prev[symbol] = float(row["PrvsClsgPric"])  # the close the day before, for the day's change
            except (KeyError, ValueError):
                pass
    if len(prices) <= 1000:
        raise ValueError("file looks wrong, only %d prices" % len(prices))
    return prices, prev

def latest(last):
    """The closing prices on the latest trading day up to `last`."""
    for back in range(12):
        day = last - datetime.timedelta(days=back)
        try:
            return day, closes(day)
        except Exception as e:
            print(day, "not available:", e)
    raise SystemExit("No price file could be downloaded")

def save(name, data):
    with open(name, "w") as f:
        json.dump(data, f, separators=(",", ":"), sort_keys=True)

today = (datetime.datetime.utcnow() + datetime.timedelta(hours=5, minutes=30)).date()
day, (prices, prev) = latest(today)
save("prices.json", {"date": day.isoformat(), "prices": prices, "prev": prev})
print("wrote", len(prices), "prices for", day)

# The last trading day of each of the five months before this one, for the graph
try:
    with open("history.json") as f:
        old = json.load(f)
except (OSError, ValueError):
    old = {}
months, end = {}, today.replace(day=1) - datetime.timedelta(days=1)
for _ in range(5):
    key = end.strftime("%Y-%m")
    if key in old:
        months[key] = old[key]
    else:
        day, (prices, _) = latest(end)
        months[key] = {"date": day.isoformat(), "prices": prices}
        print("added", day)
    end = end.replace(day=1) - datetime.timedelta(days=1)
save("history.json", months)
