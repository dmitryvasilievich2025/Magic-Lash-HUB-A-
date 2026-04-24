import base64
import json
from typing import Dict, Any
from gemini_client import GeminiClient
import google.generativeai as genai

class ImageAnalyzer:
    def __init__(self):
        self.client = GeminiClient()
        self.model = genai.GenerativeModel('gemini-2.5-flash')

    def analyze_work(self, image_path: str) -> Dict[str, Any]:
        """
        Аналізує фотографію роботи та повертає JSON з помилками та координатами.
        """
        with open(image_path, "rb") as f:
            image_data = f.read()
            
        encoded_image = base64.b64encode(image_data).decode('utf-8')
        
        prompt = """
        SYSTEM: You are a high-precision AI Lash Audit Scanner. 
        Focus EXCLUSIVELY on the GEOMETRY of the eyelash row.
        
        CRITERIA:
        1. Lash Angles: Find lashes that tilt away from the ideal central axis.
        2. Spacing: Detect uneven gaps or missed spots (Gaps).
        3. Stickies: Identify clumped/stuck lashes.
        4. Symmetry: Check mirroring between left and right eyes.

        OUTPUT FORMAT:
        Output ONLY a JSON object:
        {
          "score": 0-100,
          "strengths": ["list of strengths"],
          "annotations": [
            {
              "type": "angle",
              "label": "Похибка кута",
              "points": {"start": {"x": 10, "y": 20}, "end": {"x": 15, "y": 40}},
              "description": "Deviation from axis"
            },
            {
              "type": "gap",
              "label": "Пропуск",
              "coord": {"x": 300, "y": 250},
              "description": "Needs more volume here"
            },
            {
              "type": "sticky",
              "label": "Склейка",
              "coord": {"x": 400, "y": 100},
              "description": "Lashes are stuck together"
            }
          ],
          "summary": "Professional brief summary in Ukrainian."
        }
        """

        try:
            response = self.model.generate_content([
                prompt,
                {'mime_type': 'image/jpeg', 'data': encoded_image}
            ])
            
            # Extract JSON from response
            text = response.text
            start = text.find('{')
            end = text.rfind('}') + 1
            return json.loads(text[start:end])
        except Exception as e:
            return {"error": str(e)}

if __name__ == "__main__":
    # Test (placeholder)
    analyzer = ImageAnalyzer()
    print("Image Analyzer ready.")
