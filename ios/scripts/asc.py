# Prepara a App Store Connect para uma app: regista o Bundle ID (se faltar), descobre a equipa (Team ID)
# e confirma que a app já foi criada na App Store Connect. Usa a chave da API (segredos ASC_*).
import json, os, sys, time, urllib.request, urllib.error
import jwt  # pyjwt

KEY_ID, ISSUER, KEY = os.environ["ASC_KEY_ID"], os.environ["ASC_ISSUER_ID"], os.environ["ASC_KEY_P8"]
BUNDLE, NAME = sys.argv[1], sys.argv[2]

def token():
    now = int(time.time())
    return jwt.encode({"iss": ISSUER, "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}, KEY, algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})

def api(method, path, body=None):
    req = urllib.request.Request("https://api.appstoreconnect.apple.com" + path, method=method,
                                 data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        print("Erro da Apple", e.code, e.read().decode()[:800]); sys.exit(1)

b = api("GET", "/v1/bundleIds?filter[identifier]=" + BUNDLE + "&limit=5")["data"]
b = [x for x in b if x["attributes"]["identifier"] == BUNDLE]
if not b:
    b = [api("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {"identifier": BUNDLE, "name": NAME, "platform": "IOS"}}})["data"]]
    print("Bundle ID registado:", BUNDLE)
team = b[0]["attributes"]["seedId"]
apps = api("GET", "/v1/apps?filter[bundleId]=" + BUNDLE)["data"]
out = os.environ.get("GITHUB_OUTPUT")
with open(out, "a") if out else sys.stdout as f:
    f.write(f"team={team}\napp={'sim' if apps else 'nao'}\n")
print("Equipa:", team, "| app criada na App Store Connect:", bool(apps))
