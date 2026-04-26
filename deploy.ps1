# =================================================================
# LEAPS Roll Optimizer — GCP Multi-Service Deployment (PowerShell)
# =================================================================

$PROJECT_ID = "nextoffice-main"
$REGION = "me-west1"
$BUCKET_NAME = "nextoffice-leaps-data"
$REPO_NAME = "leaps-optimizer"
$IMAGE_NAME = "$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/app:latest"
$DASHBOARD_SERVICE = "leaps-dashboard"
$ENGINE_SERVICE = "leaps-engine-trigger"
$API_KEY = "roll-master-key-2026"

Write-Host "🚀 Starting deployment to $PROJECT_ID in $REGION..." -ForegroundColor Cyan

# 2. ENABLE SERVICES
Write-Host "🔧 Enabling required GCP APIs..." -ForegroundColor Yellow
gcloud services enable `
    artifactregistry.googleapis.com `
    run.googleapis.com `
    cloudbuild.googleapis.com `
    cloudscheduler.googleapis.com `
    storage.googleapis.com `
    --project=$PROJECT_ID

# 3. CONFIGURE STORAGE
Write-Host "📁 Preparing Persistent Storage (GCS)..." -ForegroundColor Yellow
gcloud storage buckets describe gs://$BUCKET_NAME --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    gcloud storage buckets create gs://$BUCKET_NAME --project=$PROJECT_ID --location=$REGION
    Write-Host "✅ Bucket created: gs://$BUCKET_NAME" -ForegroundColor Green
} else {
    Write-Host "ℹ️ Bucket already exists."
}

# Upload initial database if not exists
gcloud storage ls gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "💾 Seeding initial database..." -ForegroundColor Yellow
    gcloud storage cp data/leaps_optimizer.db gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID
}

# 4. CONFIGURE ARTIFACT REGISTRY
Write-Host "📦 Preparing Artifact Registry..." -ForegroundColor Yellow
gcloud artifacts repositories describe $REPO_NAME --location=$REGION --project=$PROJECT_ID 2>$null
if ($LASTEXITCODE -ne 0) {
    gcloud artifacts repositories create $REPO_NAME `
        --repository-format=docker `
        --location=$REGION `
        --project=$PROJECT_ID
}

# 5. BUILD & PUSH IMAGE
Write-Host "🏗️ Building and pushing Docker image..." -ForegroundColor Yellow
gcloud builds submit --tag $IMAGE_NAME --project=$PROJECT_ID .

# 6. DEPLOY DASHBOARD
Write-Host "🌐 Deploying LEAPS Dashboard..." -ForegroundColor Yellow
gcloud run deploy $DASHBOARD_SERVICE `
    --image=$IMAGE_NAME `
    --region=$REGION `
    --project=$PROJECT_ID `
    --platform=managed `
    --allow-unauthenticated `
    --command="npm" --args="start,--,-p,8080" `
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME `
    --add-volume-mount=volume=db-vol,mount-path=/app/data `
    --set-env-vars="DASHBOARD_API_KEY=$API_KEY,NODE_ENV=production"

$DASHBOARD_URL = gcloud run services describe $DASHBOARD_SERVICE --region=$REGION --project=$PROJECT_ID --format="value(status.url)"
Write-Host "✅ Dashboard deployed: $DASHBOARD_URL" -ForegroundColor Green

# 7. DEPLOY ENGINE TRIGGER
Write-Host "⚙️ Deploying LEAPS Engine Trigger..." -ForegroundColor Yellow
$ENGINE_ENV = "DASHBOARD_API_URL=$($DASHBOARD_URL)/api/data,DASHBOARD_API_KEY=$API_KEY"
gcloud run deploy $ENGINE_SERVICE `
    --image=$IMAGE_NAME `
    --region=$REGION `
    --project=$PROJECT_ID `
    --platform=managed `
    --no-allow-unauthenticated `
    --command="uvicorn" --args="engine.server:app,--host,0.0.0.0,--port,8080" `
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME `
    --add-volume-mount=volume=db-vol,mount-path=/app/data `
    --set-env-vars=$ENGINE_ENV

$ENGINE_URL = gcloud run services describe $ENGINE_SERVICE --region=$REGION --project=$PROJECT_ID --format="value(status.url)"
Write-Host "✅ Engine Trigger deployed: $ENGINE_URL" -ForegroundColor Green

# 8. CONFIGURE CLOUD SCHEDULER
Write-Host "⏰ Setting up Cloud Scheduler..." -ForegroundColor Yellow
$SCHEDULER_JOB = "leaps-10min-sampling"
$PROJECT_NUMBER = gcloud projects describe $PROJECT_ID --format="value(projectNumber)"
$SERVICE_ACCOUNT = "$PROJECT_NUMBER-compute@developer.gserviceaccount.com"

# Delete old job if exists
gcloud scheduler jobs delete $SCHEDULER_JOB --location=$REGION --project=$PROJECT_ID --quiet 2>$null

gcloud scheduler jobs create http $SCHEDULER_JOB `
    --location=$REGION `
    --project=$PROJECT_ID `
    --schedule="*/10 9-16 * * 1-5" `
    --time-zone="America/New_York" `
    --uri="$ENGINE_URL/trigger" `
    --http-method=POST `
    --headers="x-api-key=$API_KEY" `
    --oidc-service-account-email=$SERVICE_ACCOUNT

Write-Host "✅ Scheduler job created: $SCHEDULER_JOB" -ForegroundColor Green
Write-Host "🎉 DEPLOYMENT COMPLETE!" -ForegroundColor Green
Write-Host "Dashboard: $DASHBOARD_URL"
Write-Host "Trigger URL: $ENGINE_URL/trigger"
