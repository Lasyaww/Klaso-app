import os
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
from dotenv import load_dotenv
load_dotenv()
load_dotenv('backend/.env')
from app.services.ai_service import generate_ai_chat_response
import base64

try:
    dummy_jpeg = base64.b64decode("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=")
    resp = generate_ai_chat_response("What is shown here?", uploaded_image_bytes=dummy_jpeg, uploaded_image_mime="image/jpeg")
    print("Response:")
    print(resp)
    print("\nSUCCESS: Image query handled safely without server crash!")
except Exception as e:
    print("Error:", str(e))

