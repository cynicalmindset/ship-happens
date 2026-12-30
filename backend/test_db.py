
from app.database.connection import test_connection

try:
    result = test_connection()
    print("Supabase connected successfully!")
    print("Query result:", result)

except Exception as error:
    print("Database connection failed!")
    print(error)
