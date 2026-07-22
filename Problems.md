Only the lines with --- should be done rn others are to be ignored or given a comment in this file in the specific line 


we can add the google calendar api for adding memories
# COMMENT: In the future, this can be integrated by setting up a Google Cloud Console Developer project, requesting Calendar API scope access, and implementing a sync worker on the backend server that polls/fetches events.

we can add the google maps api for adding location -  for the timelime mapping of the memories
# COMMENT: This can be implemented by adding the Google Maps JavaScript API (or a lightweight library like Leaflet for OpenStreetMap) and referencing the lat/lng coordinates in memoriesData.js to display markers on a map canvas.

we can add the google photos api for adding memories from google photos  - google takeout data is in the form of zip files and is not in the form of json 
# COMMENT: Google Takeout zip files can be ingested by adding a server-side zip extractor (like `adm-zip`) that parses the folder structures and reads the accompanying JSON metadata files to extract timestamps, description fields, and camera EXIF information.

we can add the social media api for adding memories from social media - how all the permissions and authentication works
# COMMENT: To connect Instagram/Facebook, we need to register a Meta Developer App, implement Facebook Login for Business, request User Media access tokens, and set up a background scheduler on the server to retrieve posts.

we can add the local storage for storing the memories in the browser - have to find the limits of the amt of data (GBs of the pictures) that can be stored in the browser 
# COMMENT: LocalStorage is strictly limited to 5MB-10MB of text. For storing gigabytes of binary data/pictures directly in the browser, IndexedDB or the newer Origin Private File System (OPFS) must be used. Storage limits for these are dynamic (often up to 50% or more of available free local disk space).

we can add the two factor authentication for the user authentication using email otp - this can also be used for password reset 
# COMMENT: Two-factor authentication (2FA) can be added by integrating standard TOTP (Authenticator Apps via libraries like `otplib` and generating QR codes) or SMS APIs (like Twilio) to dispatch verification codes during login.

Make the try asking part in the AI Multimodel Reteival to get the suggestions from the ppl locations etc of the users and also give related memories to the user query 
# COMMENT: To make suggestion chips dynamic, we can write a helper function that scans MOCK_MEMORIES, MOCK_PLACES, and MOCK_PEOPLE lists and returns a random slice of values to populate the suggestions row. 


Add memories should add a new memorry object to the memories data 
# COMMENT: The memory creation modal currently simulates adding by appending data to a React state array. In a production build, the frontend form should POST to a new backend `/api/memories` endpoint to save memory document schema objects directly to MongoDB.


Sources Page ⭐ (highest priority)

Google Photos
Device Photos
Google Takeout ZIP
Instagram
Snapchat
Documents
"Invite Contributor"

This is where users begin bringing memories into the system.

Memory Import Flow
Upload files
Show upload progress
Preview imported memories
Save to database
Memory Library
Grid/list view
Filters
Search
Tags
Timeline grouping
Memory Details
Photos
Metadata
People
Places
Related memories