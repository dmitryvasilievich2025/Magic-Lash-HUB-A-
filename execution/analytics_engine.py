from typing import List, Dict, Any
import statistics

class AnalyticsEngine:
    def __init__(self, history: List[Dict[str, Any]]):
        self.history = history[:20] # Останні 20 сесій

    def calculate_trends(self) -> Dict[str, Any]:
        """
        Розраховує динаміку балів та виявляє закономірності.
        """
        if not self.history:
            return {"status": "no_data"}

        scores = [item.get("score", 0) for item in self.history]
        avg_score = statistics.mean(scores)
        
        # Виявлення сильних сторін (Strengths)
        all_strengths = []
        for item in self.history:
            all_strengths.extend(item.get("strengths", []))
        
        # Пошук топ-3 найчастіших сильних сторін
        from collections import Counter
        top_strengths = [s for s, _ in Counter(all_strengths).most_common(3)]

        return {
            "avg_score": round(avg_score, 1),
            "score_history": scores,
            "top_strengths": top_strengths,
            "is_improving": scores[0] > scores[-1] if len(scores) > 1 else False
        }

if __name__ == "__main__":
    test_history = [
        {"score": 80, "strengths": ["symmetry", "angles"]},
        {"score": 85, "strengths": ["symmetry", "spacing"]},
        {"score": 90, "strengths": ["symmetry", "cleanliness"]}
    ]
    engine = AnalyticsEngine(test_history)
    print(engine.calculate_trends())
