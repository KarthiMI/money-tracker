"""Writes prices.json: the latest closing price of every share on BSE, from the exchange's daily file.
It lists the whole market, so it says nothing about what anyone owns."""
import csv, datetime, io, json, urllib.request

URL = "https://www.bseindia.com/download/BhavCopy/Equity/BhavCopy_BSE_CM_0_0_0_{}_F_0000.CSV"
HEAD = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64)", "Referer": "https://www.bseindia.com/"}

today = (datetime.datetime.utcnow() + datetime.timedelta(hours=5, minutes=30)).date()
for back in range(12):
    day = today - datetime.timedelta(days=back)
    try:
        req = urllib.request.Request(URL.format(day.strftime("%Y%m%d")), headers=HEAD)
        text = urllib.request.urlopen(req, timeout=60).read().decode("utf-8-sig")
    except Exception as e:
        print(day, "not available:", e)
        continue
    prices = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            price = float(row["ClsPric"])
        except (KeyError, ValueError):
            continue
        if price > 0 and row.get("TckrSymb"):
            prices[row["TckrSymb"].strip().upper()] = price
    if len(prices) > 1000:
        with open("prices.json", "w") as f:
            json.dump({"date": day.isoformat(), "prices": prices}, f, separators=(",", ":"), sort_keys=True)
        print("wrote", len(prices), "prices for", day)
        break
    print(day, "file looks wrong, only", len(prices), "prices")
else:
    raise SystemExit("No price file could be downloaded")
