from datetime import datetime, date, timedelta, timezone
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Language = Literal["en", "hi", "kn"]
Area = Annotated[float, Field(gt=0, le=100000, allow_inf_nan=False)]

def today():
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date()

class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

class Crop(Record):
    id: Short
    name: Short
    variety: str = Field(default="", max_length=100)
    area: Area
    planted: date
    irrigation: Short
    notes: str = Field(default="", max_length=500)

class Entry(Record):
    id: Short
    cropId: Short
    kind: Literal["Nutrient", "Irrigation", "Observation"]
    product: Short
    amount: str = Field(default="", max_length=80)
    on: date
    reason: str = Field(min_length=1, max_length=600)

class Farm(Record):
    name: Short
    location: Short
    district: Short
    state: Short
    area: Area
    water: Short
    soil: Short
    language: Language
    crops: list[Crop] = Field(max_length=100)
    entries: list[Entry] = Field(max_length=1000)

    @model_validator(mode="after")
    def valid(self):
        crops = {c.id:c for c in self.crops}
        if len(crops) != len(self.crops) or len({e.id for e in self.entries}) != len(self.entries):
            raise ValueError("Records need distinct IDs.")
        if sum(c.area for c in self.crops) > self.area + 1e-8:
            raise ValueError("Crop areas exceed total farm area.")
        if any(c.planted > today() for c in self.crops):
            raise ValueError("Planting date cannot be in the future.")
        for entry in self.entries:
            if entry.cropId not in crops or not crops[entry.cropId].planted <= entry.on <= today():
                raise ValueError("Each log date must be between planting and today for its crop.")
            if entry.kind == "Nutrient" and not entry.amount:
                raise ValueError("Enter the nutrient quantity and unit.")
        return self

    def context(self):
        data = self.model_dump(mode="json")
        data["today"] = today().isoformat()
        data["area_unit"] = "acres"
        for crop in data["crops"]:
            crop["days_since_planting"] = (today()-date.fromisoformat(crop["planted"])).days
        return data

def demo():
    def ago(days):
        return today() - timedelta(days=days)
    return Farm(name="Ravi Kumar", location="Pandavapura", district="Mandya", state="Karnataka",
                water="Borewell", area=6, soil="Clay loam", language="en", crops=[
        Crop(id="1", name="Paddy", variety="MTU 1001", area=3, planted=ago(45), irrigation="Flood", notes="Transplanted"),
        Crop(id="2", name="Tomato", variety="Arka Rakshak", area=1, planted=ago(30), irrigation="Drip"),
        Crop(id="3", name="Maize", variety="Hybrid", area=1.5, planted=ago(56), irrigation="Sprinkler")
    ], entries=[
        Entry(id="1", cropId="1", kind="Nutrient", product="Farmyard manure", amount="3 tonnes", on=ago(45), reason="Improve soil structure at planting"),
        Entry(id="2", cropId="2", kind="Nutrient", product="Vermicompost", amount="80 kg", on=ago(6), reason="Add organic matter"),
        Entry(id="3", cropId="3", kind="Irrigation", product="Sprinkler", amount="40 minutes", on=ago(2), reason="Dry topsoil near the boundary"),
        Entry(id="4", cropId="2", kind="Observation", product="Leaf check", on=ago(1), reason="A few lower leaves are turning yellow")
    ])
