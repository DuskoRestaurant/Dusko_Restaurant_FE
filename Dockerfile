FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
ARG APP=management
ARG VITE_API_BASE_URL
ARG VITE_STAFF_APP_URL
ARG VITE_MANAGEMENT_APP_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL VITE_STAFF_APP_URL=$VITE_STAFF_APP_URL VITE_MANAGEMENT_APP_URL=$VITE_MANAGEMENT_APP_URL
RUN if [ "$APP" = "management" ]; then npm run build:management && cp -r apps/admin/dist /output; elif [ "$APP" = "staff" ]; then npm run build:staff && cp -r apps/staff/dist /output; elif [ "$APP" = "customer" ]; then npm run build:customer && cp -r apps/customer/dist /output; else exit 1; fi
FROM nginx:stable-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /output /usr/share/nginx/html
EXPOSE 80
