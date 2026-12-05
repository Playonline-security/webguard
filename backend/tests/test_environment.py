import sys

from fastapi import FastAPI
from sqlalchemy import create_engine


def test_python_version_is_312() -> None:
    assert sys.version_info[:2] == (3, 12), sys.version


def test_core_dependencies_importable() -> None:
    app = FastAPI()
    assert app is not None
    engine = create_engine("sqlite:///:memory:")
    assert engine is not None
