"""
Weather Forecasting Service integrating the free Open-Meteo API.

Provides:
- City geocoding lookup
- Current weather conditions
- 7-day daily forecast
- Recent historical weather trends (Open-Meteo archive API)
- Clear fallback to SQLite synthetic demonstration weather when offline.
  Sample data is NEVER misrepresented as live weather.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Dict, List, Optional

import requests

from database.db_connection import get_weather_records, insert_weather_record

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

CITY_COORDS: Dict[str, Dict[str, float]] = {
    "Mysuru": {"lat": 12.2958, "lon": 76.6394},
    "Bengaluru": {"lat": 12.9716, "lon": 77.5946},
    "Chennai": {"lat": 13.0827, "lon": 80.2707},
    "Mumbai": {"lat": 19.0760, "lon": 72.8777},
    "Delhi": {"lat": 28.6139, "lon": 77.2090},
    "Hyderabad": {"lat": 17.3850, "lon": 78.4867},
}

WMO_CODES: Dict[int, str] = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    71: "Light Snow",
    73: "Moderate Snow",
    80: "Light Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Hail",
    99: "Severe Thunderstorm",
}


def geocode_city(city_name: str, timeout: int = 8) -> Optional[Dict[str, Any]]:
    """Search Open-Meteo geocoding API for city coordinates."""
    if city_name in CITY_COORDS:
        return {
            "name": city_name,
            "latitude": CITY_COORDS[city_name]["lat"],
            "longitude": CITY_COORDS[city_name]["lon"],
            "country": "India",
            "source": "preset_coordinates",
        }
    try:
        resp = requests.get(
            GEOCODING_URL,
            params={"name": city_name, "count": 1, "language": "en", "format": "json"},
            timeout=timeout,
        )
        resp.raise_for_status()
        results = resp.json().get("results") or []
        if not results:
            return None
        r = results[0]
        return {
            "name": r.get("name", city_name),
            "latitude": float(r["latitude"]),
            "longitude": float(r["longitude"]),
            "country": r.get("country", ""),
            "admin1": r.get("admin1", ""),
            "source": "open_meteo_geocoding",
        }
    except Exception:
        return None


def fetch_weather_for_city(city_name: str, lat: Optional[float] = None, lon: Optional[float] = None) -> Dict[str, Any]:
    """
    Retrieve current weather and 7-day forecast from Open-Meteo.
    Falls back gracefully to clearly labeled sample weather if offline or unreachable.
    """
    coords = None
    if lat is not None and lon is not None:
        coords = {"name": city_name, "latitude": float(lat), "longitude": float(lon)}
    else:
        coords = geocode_city(city_name)

    if coords:
        try:
            resp = requests.get(
                FORECAST_URL,
                params={
                    "latitude": coords["latitude"],
                    "longitude": coords["longitude"],
                    "current": "temperature_2m,relative_humidity_2m,rain,precipitation,weather_code",
                    "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean,weather_code",
                    "timezone": "auto",
                    "forecast_days": 7,
                },
                timeout=8,
            )
            resp.raise_for_status()
            data = resp.json()
            current = data.get("current", {})
            daily = data.get("daily", {})
            wmo = int(current.get("weather_code", 0))

            forecast_rows: List[Dict[str, Any]] = []
            times = daily.get("time", [])
            for i, d_str in enumerate(times):
                d_wmo = int((daily.get("weather_code") or [0] * len(times))[i])
                forecast_rows.append(
                    {
                        "date": d_str,
                        "temp_max": round(float(daily["temperature_2m_max"][i]), 1),
                        "temp_min": round(float(daily["temperature_2m_min"][i]), 1),
                        "humidity": round(float(daily["relative_humidity_2m_mean"][i]), 1),
                        "rainfall": round(float(daily["precipitation_sum"][i]), 1),
                        "condition": WMO_CODES.get(d_wmo, "Variable"),
                    }
                )

            result = {
                "city": coords["name"],
                "latitude": coords["latitude"],
                "longitude": coords["longitude"],
                "temperature": round(float(current.get("temperature_2m", 0)), 1),
                "humidity": round(float(current.get("relative_humidity_2m", 0)), 1),
                "rainfall": round(float(current.get("precipitation", current.get("rain", 0))), 1),
                "condition": WMO_CODES.get(wmo, "Clear Sky"),
                "forecast": forecast_rows,
                "is_live": True,
                "source_label": "Live Open-Meteo API",
                "error": None,
            }

            # Store snapshot into SQLite weather_records if preset location exists
            if city_name in CITY_COORDS:
                today = date.today()
                try:
                    insert_weather_record(
                        location_name=city_name,
                        record_date=today.isoformat(),
                        year=today.year,
                        month=today.month,
                        temperature=result["temperature"],
                        humidity=result["humidity"],
                        rainfall=result["rainfall"],
                        weather_condition=result["condition"],
                        source="open_meteo_api",
                    )
                except Exception:
                    pass

            return result
        except Exception as exc:
            return _build_sample_fallback(city_name, f"Open-Meteo API unreachable: {exc}")

    return _build_sample_fallback(city_name, f"Unable to resolve coordinates for '{city_name}' while offline.")


def fetch_historical_archive(lat: float, lon: float, days_back: int = 30) -> Dict[str, Any]:
    """Fetch recent historical daily weather from Open-Meteo Archive API."""
    end_d = date.today() - timedelta(days=2)
    start_d = end_d - timedelta(days=days_back)
    try:
        resp = requests.get(
            ARCHIVE_URL,
            params={
                "latitude": lat,
                "longitude": lon,
                "start_date": start_d.isoformat(),
                "end_date": end_d.isoformat(),
                "daily": "temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum",
                "timezone": "auto",
            },
            timeout=10,
        )
        resp.raise_for_status()
        daily = resp.json().get("daily", {})
        rows = []
        for i, d_str in enumerate(daily.get("time", [])):
            rows.append(
                {
                    "date": d_str,
                    "temperature": round(float(daily["temperature_2m_mean"][i] or 0), 1),
                    "humidity": round(float(daily["relative_humidity_2m_mean"][i] or 0), 1),
                    "rainfall": round(float(daily["precipitation_sum"][i] or 0), 1),
                }
            )
        return {"is_live": True, "source_label": "Open-Meteo Historical Archive", "rows": rows, "error": None}
    except Exception as exc:
        return {"is_live": False, "source_label": "Unavailable (Offline)", "rows": [], "error": str(exc)}


def _build_sample_fallback(city_name: str, reason: str) -> Dict[str, Any]:
    """Return clearly labeled synthetic sample weather from SQLite when live API fails."""
    records = get_weather_records(city_name if city_name in CITY_COORDS else "Mysuru")
    latest = records[-1] if records else {
        "temperature": 26.4,
        "humidity": 71.0,
        "rainfall": 14.5,
        "weather_condition": "Partly Cloudy",
    }
    base_temp = float(latest["temperature"])
    base_hum = float(latest["humidity"])
    base_rain = float(latest["rainfall"]) / 30.0
    today = date.today()

    forecast_rows = []
    for i in range(7):
        day = today + timedelta(days=i)
        delta = (i % 3 - 1) * 0.8
        forecast_rows.append(
            {
                "date": day.isoformat(),
                "temp_max": round(base_temp + 3.2 + delta, 1),
                "temp_min": round(base_temp - 3.6 + delta, 1),
                "humidity": round(max(35.0, min(95.0, base_hum + (i % 2 - 0.5) * 3.0)), 1),
                "rainfall": round(max(0.0, base_rain + (i % 4) * 1.4), 1),
                "condition": str(latest.get("weather_condition", "Partly Cloudy")),
            }
        )

    coords = CITY_COORDS.get(city_name, CITY_COORDS["Mysuru"])
    return {
        "city": city_name,
        "latitude": coords["lat"],
        "longitude": coords["lon"],
        "temperature": round(base_temp, 1),
        "humidity": round(base_hum, 1),
        "rainfall": round(float(latest["rainfall"]), 1),
        "condition": str(latest.get("weather_condition", "Partly Cloudy")),
        "forecast": forecast_rows,
        "is_live": False,
        "source_label": "Sample Demonstration Data (Offline Fallback — NOT Live Weather)",
        "error": reason,
    }
