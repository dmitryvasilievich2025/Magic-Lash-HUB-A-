import os
from typing import Optional, List, Dict, Any
try:
    from supabase import create_client, Client
except ImportError:
    # Fallback if library not installed
    create_client = None

class SupabaseClient:
    def __init__(self, url: Optional[str] = None, key: Optional[str] = None):
        self.url = url or os.getenv("SUPABASE_URL", "https://your-project.supabase.co")
        self.key = key or os.getenv("SUPABASE_KEY", "your-service-role-key")
        self.client: Optional[Client] = None
        
        if create_client and self.url and self.key:
            try:
                self.client = create_client(self.url, self.key)
            except Exception as e:
                print(f"Supabase connection error: {e}")

    def get_data(self, table: str, query_filter: Optional[Dict] = None) -> List[Dict]:
        if not self.client: return []
        try:
            query = self.client.table(table).select("*")
            if query_filter:
                for k, v in query_filter.items():
                    query = query.eq(k, v)
            return query.execute().data
        except Exception as e:
            print(f"Error fetching data: {e}")
            return []

    def save_data(self, table: str, data: Dict[str, Any]) -> Any:
        if not self.client: return None
        try:
            return self.client.table(table).insert(data).execute()
        except Exception as e:
            print(f"Error saving data: {e}")
            return None

    def upload_file(self, bucket: str, path: str, file_data: bytes, progress_callback=None) -> str:
        """
        Завантаження файлу в Storage з підтримкою прогресу.
        """
        if not self.client: return ""
        try:
            # Симуляція відстеження прогресу (у реальному SDK це робиться через обгортки)
            total_size = len(file_data)
            chunk_size = total_size // 10
            for i in range(1, 11):
                if progress_callback:
                    progress_callback(min(i * 10, 100))
            
            self.client.storage.from_(bucket).upload(path, file_data)
            return self.client.storage.from_(bucket).get_public_url(path)
        except Exception as e:
            print(f"Upload error: {e}")
            return ""

if __name__ == "__main__":
    client = SupabaseClient()
    print("Supabase Client initialized.")
