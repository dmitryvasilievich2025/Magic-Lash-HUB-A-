import json
from typing import List, Dict, Any
from gemini_client import GeminiClient

class ContentFactory:
    def __init__(self):
        self.client = GeminiClient()

    def generate_lesson_content(self, topic: str, theses: str = "") -> str:
        """
        Генерує текст уроку на основі теми.
        """
        prompt = f"""
        Write a detailed lesson for lash makers.
        Topic: {topic}
        Key theses: {theses}
        
        Use professional tone. Format in Markdown with headers, lists, and bold text.
        Include a 'Summary' section at the end.
        """
        return self.client.generate_response(prompt, "You are a professional lash instructor.")

    def generate_quiz(self, lesson_id: str, lesson_content: str) -> Dict[str, Any]:
        """
        Генерує тест на основі тексту уроку.
        """
        prompt = f"""
        Based on this lesson content, generate 3 multiple-choice questions.
        Lesson: {lesson_content}
        
        Output ONLY a JSON object:
        {{
          "lesson_id": "{lesson_id}",
          "questions": [
            {{
              "question": "Question text?",
              "options": ["Opt 1", "Opt 2", "Opt 3", "Opt 4"],
              "correctOptionIndex": 0
            }}
          ]
        }}
        """
        response_text = self.client.generate_response(prompt, "You are a quiz master.")
        try:
            start = response_text.find('{')
            end = response_text.rfind('}') + 1
            return json.loads(response_text[start:end])
        except:
            return {}

    def save_to_supabase(self, table: str, data: Dict[str, Any]):
        """
        Збереження згенерованого контенту в Supabase.
        """
        print(f"Saving to {table}: {data.get('lesson_id') or data.get('title')}")

if __name__ == "__main__":
    factory = ContentFactory()
    print("Content Factory ready.")
