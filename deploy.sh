#!/bin/bash

# =================================================================
# LEAPS Roll Optimizer — GCP Multi-Service Deployment Script
# =================================================================

# 1. SETUP VARIABLES
PROJECT_ID="nextoffice-main"
REGION="me-west1"
BUCKET_NAME="nextoffice-leaps-data"
REPO_NAME="leaps-optimizer"
IMAGE_NAME="$REGION-docker.pkg.dev/$PROJECT_ID/$REPO_NAME/app:latest"
DASHBOARD_SERVICE="leaps-dashboard"
ENGINE_SERVICE="leaps-engine-trigger"
API_KEY="roll-master-key-2026" # Change this to a secure key

echo "🚀 Starting deployment to $PROJECT_ID in $REGION..."

# 2. ENABLE SERVICES
echo "🔧 Enabling required GCP APIs..."
gcloud services enable \
    artifactregistry.googleapis.com \
    run.googleapis.com \
    cloudbuild.googleapis.com \
    cloudscheduler.googleapis.com \
    storage.googleapis.com \
    --project=$PROJECT_ID

# 3. CONFIGURE STORAGE
echo "📁 Preparing Persistent Storage (GCS)..."
if ! gcloud storage buckets describe gs://$BUCKET_NAME --project=$PROJECT_ID > /dev/null 2>&1; then
    gcloud storage buckets create gs://$BUCKET_NAME --project=$PROJECT_ID --location=$REGION
    echo "✅ Bucket created: gs://$BUCKET_NAME"
else
    echo "ℹ️ Bucket already exists."
fi

# Upload initial database if not exists
if ! gcloud storage ls gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID > /dev/null 2>&1; then
    echo "💾 Seeding initial database..."
    gcloud storage cp data/leaps_optimizer.db gs://$BUCKET_NAME/leaps_optimizer.db --project=$PROJECT_ID
fi

# 4. CONFIGURE ARTIFACT REGISTRY
echo "📦 Preparing Artifact Registry..."
if ! gcloud artifacts repositories describe $REPO_NAME --location=$REGION --project=$PROJECT_ID > /dev/null 2>&1; then
    gcloud artifacts repositories create $REPO_NAME \
        --repository-format=docker \
        --location=$REGION \
        --project=$PROJECT_ID
fi

# 5. BUILD & PUSH IMAGE
echo "🏗️ Building and pushing Docker image to Artifact Registry..."
gcloud builds submit --tag $IMAGE_NAME --project=$PROJECT_ID .

# 6. DEPLOY DASHBOARD (Next.js)
echo "🌐 Deploying LEAPS Dashboard..."
gcloud run deploy $DASHBOARD_SERVICE \
    --image=$IMAGE_NAME \
    --region=$REGION \
    --project=$PROJECT_ID \
    --platform=managed \
    --allow-unauthenticated \
    --command="npm" --args="start,--,-p,8080" \
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME \
    --add-volume-mount=volume=db-vol,mount-path=/app/data \
    --set-env-vars="DASHBOARD_API_KEY=$API_KEY,NODE_ENV=production"

DASHBOARD_URL=$(gcloud run services describe $DASHBOARD_SERVICE --region=$REGION --project=$PROJECT_ID --format='value(status.url)')
echo "✅ Dashboard deployed: $DASHBOARD_URL"

# 7. DEPLOY ENGINE TRIGGER (Python FastAPI)
echo "⚙️ Deploying LEAPS Engine Trigger..."
gcloud run deploy $ENGINE_SERVICE \
    --image=$IMAGE_NAME \
    --region=$REGION \
    --project=$PROJECT_ID \
    --platform=managed \
    --no-allow-unauthenticated \
    --command="uvicorn" --args="engine.server:app,--host,0.0.0.0,--port,8080" \
    --add-volume=name=db-vol,type=cloud-storage,bucket=$BUCKET_NAME \
    --add-volume-mount=volume=db-vol,mount-path=/app/data \
    --set-env-vars="DASHBOARD_API_URL=$DASHBOARD_URL/api/data,DASHBOARD_API_KEY=$API_KEY"

ENGINE_URL=$(gcloud run services describe $ENGINE_SERVICE --region=$REGION --project=$PROJECT_ID --format='value(status.url)')
echo "✅ Engine Trigger deployed: $ENGINE_URL"

# 8. CONFIGURE CLOUD SCHEDULER (US Market Hours)
# Schedule: Every 10 mins during 9:30-16:00 ET (Monday-Friday)
# In Cron using Timezone 'America/New_York': */10 9-16 * * 1-5
echo "⏰ Setting up Cloud Scheduler..."
SCHEDULER_JOB="leaps-10min-sampling"

# Delete old job if exists
gcloud scheduler jobs delete $SCHEDULER_JOB --location=$REGION --project=$PROJECT_ID --quiet > /dev/null 2>&1

gcloud scheduler jobs create http $SCHEDULER_JOB \
    --location=$REGION \
    --project=$PROJECT_ID \
    --schedule="*/10 9-16 * * 1-5" \
    --time-zone="America/New_York" \
    --uri="$ENGINE_URL/trigger" \
    --http-method=POST \
    --headers="x-api-key=$API_KEY" \
    --oidc-service-account-email="$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')-compute@developer.gserviceaccount.com"

echo "✅ Scheduler job created: $SCHEDULER_JOB"
echo "🎉 DEPLOYMENT COMPLETE!"
echo "Dashboard: $DASHBOARD_URL"
echo "Trigger URL: $ENGINE_URL/trigger"
