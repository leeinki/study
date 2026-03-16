# 구글 드라이브 폴더 일괄 생성 스크립트
# pip install google-api-python-client google-auth

from googleapiclient.discovery import build
from google.oauth2 import service_account  # 또는 OAuth2

# ── 설정 ──────────────────────────────────────────────
SCOPES = ["https://www.googleapis.com/auth/drive"]
SERVICE_ACCOUNT_FILE = "credentials.json"  # 서비스 계정 키 파일 경로

PARENT_FOLDER_ID = "1ukQ9x9jGxd3Dsk1p085hl7NGROcUfe0W"  # SH컨설팅 폴더

folders = [
    "01_건설업등록신청서",
    "02_임원기본증명서",
    "03_임원현주소지확인",
    "04_4대사회보험사업장가입자명부",
    "05_기술인력근로계약서",
    "06_기술인력경력수첩-자격증사본",
    "07_기술인력고용보험이력내역서",
    "08_사무실사진대장",
    "09_사무실임대차계약서",
    "10_사무실평면도",
    "11_사무실대표번호-팩스확인",
    "12_보증가능금액확인서-출자예치증명원",
    "13_대표이사개인인감증명서",
    "14_법인인감증명서",
    "15_법인등기부등본",
    "16_대표이사신분증사본",
    "A_재무제표확인원(기업진단)",
    "B_예금잔액증명서(기업진단)",
    "C_예금거래내역서(기업진단)",
]

# ── 인증 ──────────────────────────────────────────────
creds = service_account.Credentials.from_service_account_file(
    SERVICE_ACCOUNT_FILE, scopes=SCOPES
)

# ── 폴더 생성 ─────────────────────────────────────────
service = build("drive", "v3", credentials=creds)

for folder_name in folders:
    metadata = {
        "name": folder_name,
        "mimeType": "application/vnd.google-apps.folder",
        "parents": [PARENT_FOLDER_ID],
    }
    folder = service.files().create(body=metadata, fields="id, name").execute()
    print(f"✅ {folder['name']} — {folder['id']}")
