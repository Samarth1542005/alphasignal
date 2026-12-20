import pandas as pd

from .train import HORIZONS, forecast_at, load_series


def get_predictions(ticker: str):
    series = load_series(ticker)
    origin = len(series.close) - 1
    last_date = series.dates[origin]
    # Weekday estimates keep the original API field. Sessions are authoritative
    # because exchange holidays can shift individual calendar dates.
    dates = pd.bdate_range(last_date.date() + pd.Timedelta(days=1), periods=len(HORIZONS))
    return [
        {
            "session": h,
            "date": day.strftime("%Y-%m-%d"),
            "as_of": last_date.strftime("%Y-%m-%d"),
            "reference_price": round(float(series.close[origin]), 2),
            "predicted_price": forecast_at(series, origin, h),
        }
        for h, day in zip(HORIZONS, dates)
    ]
