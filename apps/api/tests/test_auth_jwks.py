"""Supabase asymmetric signing keys (ES256 via JWKS), and the default-ordering column guard."""
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app import auth
from app.store.schema import TABLES

URL = "https://x.supabase.co"
SUB = "11111111-1111-1111-1111-111111111111"


class _Key:
    def __init__(self, key):
        self.key = key


@pytest.fixture
def keys(monkeypatch):
    good = ec.generate_private_key(ec.SECP256R1())

    class FakeJWKS:
        def get_signing_key_from_jwt(self, token):
            return _Key(good.public_key())

    monkeypatch.setitem(auth._JWKS, f"{URL}/auth/v1/.well-known/jwks.json", FakeJWKS())
    return good


def _token(key, alg="ES256", **over):
    claims = {"sub": SUB, "email": "j@x.com", "aud": "authenticated", "iss": f"{URL}/auth/v1", "exp": 4102444800, **over}
    return jwt.encode(claims, key, algorithm=alg)


class _S:
    supabase_url = URL
    supabase_jwt_secret = ""


def test_es256_token_accepted(keys):
    assert auth._decode_supabase(_S(), _token(keys))["sub"] == SUB


@pytest.mark.parametrize("over", [{"iss": "https://evil.supabase.co/auth/v1"}, {"aud": "anon"}, {"exp": 1}])
def test_es256_bad_claims_rejected(keys, over):
    with pytest.raises(jwt.PyJWTError):
        auth._decode_supabase(_S(), _token(keys, **over))


def test_es256_wrong_key_rejected(keys):
    with pytest.raises(jwt.PyJWTError):
        auth._decode_supabase(_S(), _token(ec.generate_private_key(ec.SECP256R1())))


def test_hs256_rejected_without_secret(keys):
    with pytest.raises(jwt.PyJWTError):
        auth._decode_supabase(_S(), _token("some-shared-secret-value-of-length-32b", alg="HS256"))


def test_every_table_supports_default_ordering():
    # Store.find() orders by created_at unless told otherwise; PostgREST rejects unknown columns.
    assert [t for t, cols in TABLES.items() if "created_at" not in cols] == []
