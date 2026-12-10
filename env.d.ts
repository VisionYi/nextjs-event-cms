declare namespace NodeJS {
  interface ProcessEnv {
    APP_ENV?: 'local' | 'test' | 'production';

    DB_ADMIN_USER?: string;
    DB_ADMIN_PASSWORD?: string;
    PGHOST?: string;
    PGPORT?: string;
    PGDATABASE?: string;
    PGUSER?: string;
    PGPASSWORD?: string;

    AUTH_GOOGLE_ID?: string;
    AUTH_GOOGLE_SECRET?: string;
    BETTER_AUTH_URL?: string;
    BETTER_AUTH_SECRET?: string;

    COVER_UPLOAD_DIR?: string;
    EVENT_PHOTO_UPLOAD_DIR?: string;
    SEED_BUNDLE?: string;
  }
}
