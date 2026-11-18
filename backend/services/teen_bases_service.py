import unicodedata

VALID_UFS = {
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
    "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
    "RS", "RO", "RR", "SC", "SP", "SE", "TO"
}

def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize('NFKD', text)
    return "".join([c for c in nfkd if not unicodedata.combining(c)])

def normalize_key(name: str, city: str, uf: str) -> str:
    n = " ".join(strip_accents(name.strip().lower()).split())
    c = " ".join(strip_accents(city.strip().lower()).split())
    u = uf.strip().lower()
    return f"{n}|{c}|{u}"
