"""City matching for filters. People type their city in many ways ("New Delhi", "Delhi NCR", "Gurgaon"), so a
city filter matches by substring, and the Delhi region (NCR) is treated as one market."""
import re

NCR = ("delhi", "ncr", "gurgaon", "gurugram", "noida", "faridabad", "ghaziabad")


def city_params(city: str, column: str = "city") -> dict:
    """PostgREST query params that select rows in `city`. Returns {} for an empty city."""
    c = (city or "").strip().lower()
    if not c:
        return {}
    if any(k in c for k in NCR):
        return {"or": "(" + ",".join(f"{column}.ilike.*{k}*" for k in NCR) + ")"}
    safe = re.sub(r"[,()*:\\\"]", "", c)
    return {column: f"ilike.*{safe}*"} if safe else {}
