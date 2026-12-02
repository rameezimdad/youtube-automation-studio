"""
Developed by Mohammad Rameez Imdad (Rameez Scripts)
WhatsApp: https://wa.me/923435347417 (For Custom Projects)
YouTube: https://www.youtube.com/@rameezimdad (Subscribe for more!)
"""
from typing import Literal
from pydantic import BaseModel, Field

Camera = Literal["zoom_in", "zoom_out", "pan_left", "pan_right", "pan_up", "pan_down", "static"]


class Idea(BaseModel):
    title: str
    angle: str
    hook_question: str
    why_it_works: str


class Ideas(BaseModel):
    ideas: list[Idea]


class Brief(BaseModel):
    working_title: str
    logline: str
    angle: str = Field(description="what makes this telling different from other videos on the topic")
    central_question: str
    audience_promise: str = Field(description="what the viewer will know by the end")
    tone: str
    key_beats: list[str] = Field(description="5-8 story beats in order")
    research_questions: list[str]
    visual_world: str = Field(description="era, places, people, objects the designers must show")


class Chapter(BaseModel):
    title: str = Field(description="short evocative chapter title, 2-6 words")
    narration: str = Field(description="spoken narration, paragraphs separated by blank lines")


class Script(BaseModel):
    title: str
    hook: str = Field(description="cold open, 20-45 seconds, ends on the central question")
    chapters: list[Chapter]
    outro: str = Field(description="answer + reflection + comment question + subscribe line")


class Edit(BaseModel):
    notes: list[str] = Field(description="what was wrong and what you changed")
    unverified: list[str] = Field(description="claims you could not confirm from the research")
    script: Script


class Character(BaseModel):
    id: str = Field(description="short lowercase id, e.g. moses")
    name: str
    look: str = Field(description="age, face, hair, build, clothing, colours, era-accurate details")


class Place(BaseModel):
    id: str
    name: str
    look: str


class Bible(BaseModel):
    style: str = Field(description="one global visual style line used on every image")
    palette: str
    lighting: str
    era_notes: str = Field(description="architecture, costume, weapons, objects of the period")
    avoid: str = Field(description="what must never appear (text, logos, modern objects...)")
    characters: list[Character] = Field(description="recurring people, max 6")
    places: list[Place]


class Casting(BaseModel):
    voice: str
    style: str = Field(description="short delivery note, under 12 words")
    why: str


class Shot(BaseModel):
    id: int
    shot: str = Field(description="extreme wide / wide / medium / close-up / detail / aerial / map")
    subject: str = Field(description="exactly what we see")
    characters: list[str] = Field(description="character ids visible, from the bible")
    place: str
    camera: Camera
    mood: str
    motion: bool = Field(description="true only for a key moment that deserves a real video clip")
    action: str = Field(description="for motion shots: the movement in the clip; else empty")


class Shots(BaseModel):
    shots: list[Shot]


class Prompt(BaseModel):
    id: int
    prompt: str = Field(description="full image prompt, 40-90 words, no style words, no text in image")


class Prompts(BaseModel):
    prompts: list[Prompt]


class Cue(BaseModel):
    sections: list[int] = Field(description="section indexes this cue covers, consecutive")
    prompt: str = Field(description="instrumental music brief: genre, instruments, tempo, mood, build")


class Score(BaseModel):
    cues: list[Cue]


class Thumb(BaseModel):
    image_prompt: str
    text: str = Field(description="2-6 words, uppercase, usually a question ending in ?, the curiosity gap")
    highlight: str = Field(description="the 1-2 key words from text drawn in yellow-orange")
    side: Literal["left", "right"] = Field(description="where the text sits; subject on the other side")


class Seo(BaseModel):
    title: str = Field(description="under 70 characters, honest curiosity")
    alt_titles: list[str]
    description: str = Field(description="2-3 short paragraphs, no chapter list, no links")
    tags: list[str]
    hashtags: list[str] = Field(description="exactly 3")


class Soft(BaseModel):
    prompt: str
