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
        Analyze this eyelash extension work.
        Focus on:
        1. Lash Angles (check for consistency).
        2. Spacing from the eyelid.
        3. Stickies (stuck lashes).
        4. Symmetry.

        Output ONLY a JSON object in this format:
        {
          "score": 85,
          "strengths": ["Good inner corners"],
          "errors": [
            {
              "type": "angle",
              "coord": {"x": 150, "y": 200},
              "description": "Incorrect tilt angle"
            },
            {
              "type": "sticky",
              "coord": {"x": 300, "y": 250},
              "description": "Visible sticky lashes"
            }
          ],
          "summary": "Overall good, but watch the outer corners."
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
