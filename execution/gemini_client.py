import os
import google.generativeai as genai
from typing import List, Dict, Optional

# РОБОЧИЙ КЛЮЧ З ПРОЕКТУ
WORKING_API_KEY = "AIzaSyCB_aIk4zn6SE8v4OZ1cdB_VYke-_YbunA"

class GeminiClient:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or WORKING_API_KEY
        genai.configure(api_key=self.api_key)
        self.model_name = "gemini-2.5-flash"
        self.model = genai.GenerativeModel(
            model_name=self.model_name,
            generation_config={
                "temperature": 0.7,
                "top_p": 0.95,
                "top_k": 64,
                "max_output_tokens": 8192,
            }
        )

    def generate_response(self, prompt: str, system_instruction: str = "") -> str:
        """
        Генерує текстову відповідь на основі промпта та системної інструкції.
        """
        try:
            full_model = genai.GenerativeModel(
                model_name=self.model_name,
                system_instruction=system_instruction
            )
            response = full_model.generate_content(prompt)
            return response.text
        except Exception as e:
            return f"Error generating response: {str(e)}"

    def process_logic(self, user_input: str, context: str = "") -> str:
        """
        Використовується для вилучення команд (JSON) з тексту користувача.
        """
        system_instruction = f"""
        You are ARI, a logic engine for Magic Lash HUB.
        Your goal is to extract actions from user input.
        Context: {context}
        Output ONLY valid JSON actions like {{"action": "NAVIGATE", "payload": {{"tab": "..."}}}}
        """
        return self.generate_response(user_input, system_instruction)

if __name__ == "__main__":
    client = GeminiClient()
    print("Testing Gemini Client...")
    resp = client.generate_response("Привіт, ARI! Як твої справи?", "Ти - ARI, професійний асистент.")
    print(f"Response: {resp}")
