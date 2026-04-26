# =================================================================
# LEAPS Roll Optimizer - GCP Deployment (ASCII ONLY)
# =================================================================

$PROJECT_ID = "nextoffice-main"
$REGION = "me-west1"
$BUCKET_NAME = "nextoffice-leaps-data"
$REPO_NAME = "leaps-optimizer"
$IMAGE_NAME = "$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/app:latest"
$DASHBOARD_SERVICE = "leaps-dashboard"
$ENGINE_SERVICE = "leaps-engine-trigger"
$API_KEY = "roll-master-key-2026"
$TELEGRAM_BOT_TOKEN = "8442918441:AAEZjhExbEzsP7nJtYIg_hL9eHebg08F59M"
$TELEGRAM_CHAT_ID = "7910834714"

Write-Host "Starting deployment to $PROJECT_ID in $REGION..."

# 2. ENABLE SERVICES
Write-Host "Enabling required GCP APIs..."
gcloud.cmd services enable `
    artifactregistry.googleapis.com `
    run.googleapis.com `
    cloudbuild.googleapis.com `
    cloudscheduler.googleapis.com `
    storage.googleapis.com `
    --project=$PROJECT_ID

# 3. CONFIGURE STORAGE
Write-Host "Preparing Persistent Storage (GCS)..."
gcloud.cmd storage buckets describe gs://$BUCKET_NAME --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    gcloud.cmd storage buckets create gs://$BUCKET_NAME --project=$PROJECT_ID --location=$REGION
    Write-Host "Bucket created: gs://$BUCKET_NAME"
} else {
    Write-Host "Bucket already exists."
}

# Upload initial database if not exists
gcloud.cmd storage ls gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Seeding initial database..."
    gcloud.cmd storage cp data/leaps_optimizer.db gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID
}

# 4. CONFIGURE ARTIFACT REGISTRY
Write-Host "Preparing Artifact Registry..."
gcloud.cmd artifacts repositories describe $REPO_NAME --location=$REGION --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    gcloud.cmd artifacts repositories create $REPO_NAME `
        --repository-format=docker `
        --location=$REGION `
        --project=$PROJECT_ID
}

# 5. BUILD & PUSH IMAGE
Write-Host "Building and pushing Docker image..."
gcloud.cmd builds submit --tag $IMAGE_NAME --project=$PROJECT_ID .

# 6. DEPLOY DASHBOARD
Write-Host "Deploying LEAPS Dashboard..."
gcloud.cmd run deploy $DASHBOARD_SERVICE `
    --image=$IMAGE_NAME `
    --region=$REGION `
    --project=$PROJECT_ID `
    --platform=managed `
    --allow-unauthenticated `
    --command="npm" --args="start,--,-p,8080" `
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME `
    --add-volume-mount=volume=db-vol,mount-path=/app/data `
    --timeout=60 `
    --set-env-vars="DASHBOARD_API_KEY=$API_KEY,NODE_ENV=production,TELEGRAM_BOT_TOKEN=$TELEGRAM_BOT_TOKEN,TELEGRAM_CHAT_ID=$TELEGRAM_CHAT_ID,TRADING_START=10:30,TRADING_END=15:00"

$DASHBOARD_URL = gcloud.cmd run services describe $DASHBOARD_SERVICE --region=$REGION --project=$PROJECT_ID --format="value(status.url)"
Write-Host "Dashboard deployed: $DASHBOARD_URL"

# 7. DEPLOY ENGINE TRIGGER
Write-Host "Deploying LEAPS Engine Trigger..."
$ENGINE_ENV = "DASHBOARD_API_URL=$($DASHBOARD_URL)/api/data,DASHBOARD_API_KEY=$API_KEY,TELEGRAM_BOT_TOKEN=$TELEGRAM_BOT_TOKEN,TELEGRAM_CHAT_ID=$TELEGRAM_CHAT_ID"
gcloud.cmd run deploy $ENGINE_SERVICE `
    --image=$IMAGE_NAME `
    --region=$REGION `
    --project=$PROJECT_ID `
    --platform=managed `
    --no-allow-unauthenticated `
    --command="uvicorn" --args="engine.server:app,--host,0.0.0.0,--port,8080" `
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME `
    --add-volume-mount=volume=db-vol,mount-path=/app/data `
    --timeout=60 `
    --set-env-vars="$($ENGINE_ENV),TRADING_START=10:30,TRADING_END=15:00"

$ENGINE_URL = gcloud.cmd run services describe $ENGINE_SERVICE --region=$REGION --project=$PROJECT_ID --format="value(status.url)"
Write-Host "Engine Trigger deployed: $ENGINE_URL"

# 8. CONFIGURE CLOUD SCHEDULER
Write-Host "Setting up Cloud Scheduler..."
$SCHEDULER_REGION = "europe-west1"
$SCHEDULER_JOB = "leaps-15min-sampling-il"
$PROJECT_NUMBER = gcloud.cmd projects describe $PROJECT_ID --format="value(projectNumber)"
$SERVICE_ACCOUNT = "$PROJECT_NUMBER-compute@developer.gserviceaccount.com"

# Delete old jobs if exists
gcloud.cmd scheduler jobs delete leaps-10min-sampling --location=$SCHEDULER_REGION --project=$PROJECT_ID --quiet 2>$null
gcloud.cmd scheduler jobs delete $SCHEDULER_JOB --location=$SCHEDULER_REGION --project=$PROJECT_ID --quiet 2>$null

# New Schedule: 17:30 - 22:00 Israel Time, Every 15 mins
# Cron: 30,45 17; */15 18-21; 0 22
gcloud.cmd scheduler jobs create http $SCHEDULER_JOB `
    --location=$SCHEDULER_REGION `
    --project=$PROJECT_ID `
    --schedule="*/15 17-22 * * 1-5" `
    --time-zone="Asia/Jerusalem" `
    --uri="$ENGINE_URL/trigger" `
    --http-method=POST `
    --headers="x-api-key=$API_KEY" `
    --oidc-service-account-email=$SERVICE_ACCOUNT

# Skip secondary update, one job is enough with the broad cron and engine-side filtering.
Write-Host "Scheduler job created: $SCHEDULER_JOB"
Write-Host "DEPLOYMENT COMPLETE!"
Write-Host "Dashboard: $DASHBOARD_URL"
Write-Host "Trigger URL: $ENGINE_URL/trigger"
