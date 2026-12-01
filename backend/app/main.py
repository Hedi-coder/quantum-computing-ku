"""Minimal API for the course. No database, no auth: just enough to inspect."""

from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

Lang = Literal["en", "ckb"]


class Lesson(BaseModel):
    id: int
    slug: str
    title: str
    lang: Lang


# Titles mirror strings.en.js and strings.ckb.js at the repo root.
_TITLES: dict[Lang, list[str]] = {
    "en": [
        "Qubits",
        "Writing a qubit down",
        "The double-slit experiment",
        "Superposition",
        "Measurement outcomes",
        "Operations on qubits",
    ],
    "ckb": [
        "کیوبیت",
        "نووسینەوەی کیوبیت",
        "تاقیکردنەوەی دوو درز",
        "سوپەرپۆزیشن",
        "ئەنجامەکانی پێوان",
        "کردارەکان لەسەر کیوبیت",
    ],
}
_SLUGS = ["qubits", "writing-a-qubit", "double-slit", "superposition", "measurement", "operations"]

app = FastAPI(title="Quantum Computing Ku API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/lessons")
def lessons(lang: Lang = "en") -> list[Lesson]:
    return [
        Lesson(id=i + 1, slug=slug, title=title, lang=lang)
        for i, (slug, title) in enumerate(zip(_SLUGS, _TITLES[lang]))
    ]
