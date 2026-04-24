import json
from typing import List, Dict, Any

class ProgressTracker:
    def __init__(self, total_lessons: int):
        self.total_lessons = total_lessons
        self.completed_lessons = set()

    def mark_lesson_complete(self, lesson_id: str):
        """
        Позначає урок як вивчений.
        """
        self.completed_lessons.add(lesson_id)
        return self.calculate_progress()

    def calculate_progress(self) -> Dict[str, Any]:
        """
        Розраховує відсоток прогресу та повертає статус "Золотої лінії".
        """
        if self.total_lessons == 0: return {"percent": 0, "status": "empty"}
        
        percent = (len(self.completed_lessons) / self.total_lessons) * 100
        
        status = "beginner"
        if percent >= 100: status = "master"
        elif percent >= 75: status = "pro"
        elif percent >= 40: status = "intermediate"
        
        return {
            "percent": round(percent, 1),
            "completed_count": len(self.completed_lessons),
            "total": self.total_lessons,
            "status": status,
            "is_gold_active": percent > 0
        }

    def get_trophy_status(self) -> bool:
        """Повертає True, якщо курс завершено."""
        return len(self.completed_lessons) == self.total_lessons

if __name__ == "__main__":
    tracker = ProgressTracker(total_lessons=10)
    tracker.mark_lesson_complete("lesson_1")
    tracker.mark_lesson_complete("lesson_2")
    print(tracker.calculate_progress())
