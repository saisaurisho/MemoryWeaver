import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { areFriends, getFriendIds } from "../utils/friendship.js";
import { sendAIRequest } from "../utils/aiQueue.js";

import {
  upload,
  cloudinary,
  getAlbumUrlPath,
  uploadBufferToCloudinary,
} from "../middleware/upload.js";

const router = express.Router();

// ============================================================
// GET ALL MEMORIES
// GET /api/memories
// ============================================================
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };

    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }

    const memories = await Memory.find(query).sort({
      createdAt: -1,
    });

    return res.json(memories);
  } catch (error) {
    console.error("Failed to get memories:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
});

// ============================================================
// GET SINGLE MEMORY
// GET /api/memories/:id
// ============================================================
router.get("/:id", protect, async (req, res) => {
  const requesterId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);

    if (!memory) {
      return res.status(404).json({
        message: "Memory not found",
      });
    }

    // Owner always has access
    if (memory.userId === requesterId) {
      return res.json(memory);
    }

    // Non-owner must be a friend
    const friends = await areFriends(
      memory.userId,
      requesterId
    );

    if (!friends) {
      return res.status(403).json({
        message: "Not authorized to view this memory",
      });
    }

    // Check restrictions
    if (
      memory.restrictedUsers &&
      memory.restrictedUsers.includes(requesterId)
    ) {
      return res.status(403).json({
        message:
          "Access to this memory has been restricted",
      });
    }

    return res.json(memory);
  } catch (error) {
    console.error("Failed to get memory:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
});

// ============================================================
// GET MEMORY RESTRICTIONS
// GET /api/memories/:id/restrictions
// ============================================================
router.get(
  "/:id/restrictions",
  protect,
  async (req, res) => {
    const userId = req.user._id.toString();
    const { id } = req.params;

    try {
      const memory = await Memory.findOne({
        _id: id,
        userId,
      });

      if (!memory) {
        return res.status(404).json({
          message: "Memory not found",
        });
      }

      const friendIds = await getFriendIds(userId);

      const User = (
        await import("../models/User.js")
      ).default;

      const friends = await User.find({
        _id: {
          $in: friendIds,
        },
      }).select(
        "name displayName profilePicture"
      );

      const result = friends.map((friend) => ({
        _id: friend._id,
        name:
          friend.displayName ||
          friend.name,
        profilePicture:
          friend.profilePicture,

        restricted:
          memory.restrictedUsers.includes(
            friend._id.toString()
          ),
      }));

      return res.json(result);
    } catch (error) {
      console.error(
        "Failed to get restrictions:",
        error
      );

      return res.status(500).json({
        message: error.message,
      });
    }
  }
);

// ============================================================
// UPDATE MEMORY RESTRICTIONS
// PATCH /api/memories/:id/restrictions
// ============================================================
router.patch(
  "/:id/restrictions",
  protect,
  async (req, res) => {
    const userId = req.user._id.toString();
    const { id } = req.params;

    const { restrictedUsers } = req.body;

    if (!Array.isArray(restrictedUsers)) {
      return res.status(400).json({
        message:
          "restrictedUsers must be an array",
      });
    }

    try {
      const memory =
        await Memory.findOneAndUpdate(
          {
            _id: id,
            userId,
          },
          {
            restrictedUsers,
          },
          {
            new: true,
            runValidators: true,
          }
        );

      if (!memory) {
        return res.status(404).json({
          message: "Memory not found",
        });
      }

      return res.json(memory);
    } catch (error) {
      console.error(
        "Failed to update restrictions:",
        error
      );

      return res.status(400).json({
        message: error.message,
      });
    }
  }
);

// ============================================================
// CREATE MEMORY WITHOUT MEDIA
// POST /api/memories
// ============================================================
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();

  const memoryData = {
    ...req.body,
    userId,
  };

  try {
    const memory =
      await Memory.create(memoryData);

    return res.status(201).json(memory);
  } catch (error) {
    console.error(
      "Memory creation failed:",
      error
    );

    return res.status(400).json({
      message: error.message,
    });
  }
});

// ============================================================
// CREATE MEMORY WITH MEDIA
// POST /api/memories/upload
// ============================================================
router.post(
  "/upload",
  protect,

  upload.fields([
    {
      name: "media",
      maxCount: 50,
    },
    {
      name: "googleMedia",
      maxCount: 50,
    },
  ]),

  async (req, res) => {
    const userId =
      req.user._id.toString();

    const {
      album,
      description,
      keepPrivate,
      memSpaceId,
      tags,
      requestId,
    } = req.body;

    // --------------------------------------------------------
    // Validate album
    // --------------------------------------------------------

    if (!album || !album.trim()) {
      return res.status(400).json({
        message: "Album name is required",
      });
    }

    try {
      // ------------------------------------------------------
      // IDEMPOTENCY CHECK
      // ------------------------------------------------------

      if (requestId) {
        const existing =
          await Memory.findOne({
            userId,
            requestId,
          });

        if (existing) {
          console.log(
            "Existing memory found for requestId"
          );

          return res.status(200).json(
            existing
          );
        }
      }

      // ------------------------------------------------------
      // GET UPLOADED FILES
      // ------------------------------------------------------

      const deviceFiles =
        req.files?.media || [];

      const googleFiles =
        req.files?.googleMedia || [];

      const isPrivate =
        keepPrivate === "true" ||
        keepPrivate === true;

      // ------------------------------------------------------
      // CLOUDINARY FOLDER
      // ------------------------------------------------------

      const folder =
        `memoryweaver/${getAlbumUrlPath(
          userId,
          album
        )}`;

      // ------------------------------------------------------
      // UPLOAD FILE TO CLOUDINARY
      // ------------------------------------------------------

      const uploadAndBuildItem = async (
        file,
        idx,
        source
      ) => {
        const result =
          await uploadBufferToCloudinary(
            file,
            folder
          );

        return {
          // IMPORTANT:
          // This is a STRING ID.
          // AIAnalysis.mediaId must therefore
          // also be a String.
          id: `media-${Date.now()}-${idx}-${Math.round(
            Math.random() * 1000000
          )}`,

          url: result.secure_url,

          publicId:
            result.public_id,

          caption:
            file.originalname,

          source,

          timestamp:
            new Date().toISOString(),
        };
      };

      // ------------------------------------------------------
      // DEVICE MEDIA
      // ------------------------------------------------------

      const deviceMediaItems =
        await Promise.all(
          deviceFiles.map(
            (file, index) =>
              uploadAndBuildItem(
                file,
                index,
                "Device Upload"
              )
          )
        );

      // ------------------------------------------------------
      // GOOGLE MEDIA
      // ------------------------------------------------------

      const googleMediaItems =
        await Promise.all(
          googleFiles.map(
            (file, index) =>
              uploadAndBuildItem(
                file,
                index,
                isPrivate
                  ? "Private Google Photos"
                  : "Google Photos"
              )
          )
        );

      // ------------------------------------------------------
      // COMBINE ALL MEDIA
      // ------------------------------------------------------

      const allMediaItems = [
        ...deviceMediaItems,
        ...googleMediaItems,
      ];

      if (allMediaItems.length === 0) {
        return res.status(400).json({
          message:
            "No media files were uploaded",
        });
      }

      // ------------------------------------------------------
      // PARSE TAGS
      // ------------------------------------------------------

      let parsedTags = [];

      if (tags) {
        try {
          parsedTags = JSON.parse(tags);

          if (!Array.isArray(parsedTags)) {
            parsedTags = [];
          }
        } catch (error) {
          console.warn(
            "Could not parse tags"
          );

          parsedTags = [];
        }
      }

      // ------------------------------------------------------
      // SOURCES
      // ------------------------------------------------------

      const sources = [];

      if (deviceMediaItems.length > 0) {
        sources.push({
          name: "Device Upload",
          count:
            deviceMediaItems.length,
        });
      }

      if (googleMediaItems.length > 0) {
        sources.push({
          name: isPrivate
            ? "Private Google Photos"
            : "Google Photos",

          count:
            googleMediaItems.length,
        });
      }

      // ------------------------------------------------------
      // CREATE MEMORY
      // ------------------------------------------------------

      let memory;

      try {
        memory = await Memory.create({
          userId,

          requestId:
            requestId || undefined,

          memSpaceId:
            memSpaceId || "personal",

          title:
            album.trim(),

          description:
            description?.trim() ||
            `Imported album "${album.trim()}"`,

          coverImage:
            allMediaItems[0].url,

          location:
            googleMediaItems.length > 0
              ? "Google Photos"
              : "",

          dateFormatted:
            "Recently Added",

          mediaCount:
            allMediaItems.length,

          // IMPORTANT:
          // Save the flat media list also.
          media:
            allMediaItems,

          sources,

          tags:
            parsedTags,

          timeline: [
            {
              title:
                "Uploaded Media",

              time:
                new Date().toISOString(),

              media:
                allMediaItems,
            },
          ],
        });
      } catch (err) {
        // --------------------------------------------------
        // HANDLE DUPLICATE REQUEST ID
        // --------------------------------------------------

        if (
          err.code === 11000 &&
          requestId
        ) {
          const winner =
            await Memory.findOne({
              userId,
              requestId,
            });

          if (winner) {
            return res
              .status(200)
              .json(winner);
          }
        }

        throw err;
      }

      // ------------------------------------------------------
      // SEND EACH MEDIA TO AI WORKER
      // ------------------------------------------------------

      for (const media of allMediaItems) {
        try {
          await sendAIRequest({
            imagePath:
              media.url,

            // IMPORTANT:
            // This is media.id, NOT MongoDB ObjectId.
            mediaId:
              media.id,

            memoryId:
              memory._id.toString(),

            userId,
          });

          console.log(
            `AI analysis queued for ${media.id}`
          );
        } catch (error) {
          console.error(
            `Failed to queue AI analysis for ${media.id}:`,
            error.message
          );
        }
      }

      // ------------------------------------------------------
      // RETURN CREATED MEMORY
      // ------------------------------------------------------

      return res.status(201).json(
        memory
      );
    } catch (error) {
      console.error(
        "Memory upload failed:",
        error
      );

      return res.status(400).json({
        message: error.message,
      });
    }
  }
);

// ============================================================
// UPDATE MEMORY
// PUT /api/memories/:id
// ============================================================
router.put(
  "/:id",
  protect,
  async (req, res) => {
    const userId =
      req.user._id.toString();

    const { id } = req.params;

    try {
      const memory =
        await Memory.findOneAndUpdate(
          {
            _id: id,
            userId,
          },

          req.body,

          {
            new: true,
            runValidators: true,
          }
        );

      if (!memory) {
        return res.status(404).json({
          message:
            "Memory not found",
        });
      }

      return res.json(memory);
    } catch (error) {
      console.error(
        "Memory update failed:",
        error
      );

      return res.status(400).json({
        message: error.message,
      });
    }
  }
);

// ============================================================
// DELETE SINGLE MEDIA
// DELETE /api/memories/:id/media/:mediaId
// ============================================================
router.delete(
  "/:id/media/:mediaId",
  protect,
  async (req, res) => {
    const userId =
      req.user._id.toString();

    const {
      id,
      mediaId,
    } = req.params;

    try {
      const memory =
        await Memory.findOne({
          _id: id,
          userId,
        });

      if (!memory) {
        return res.status(404).json({
          message:
            "Memory not found",
        });
      }

      let removedMedia = null;

      // ------------------------------------------------------
      // REMOVE FROM TIMELINE
      // ------------------------------------------------------

      for (const entry of memory.timeline) {
        const index =
          entry.media.findIndex(
            (media) =>
              media.id === mediaId
          );

        if (index !== -1) {
          removedMedia =
            entry.media[index];

          entry.media.splice(
            index,
            1
          );

          break;
        }
      }

      // ------------------------------------------------------
      // REMOVE FROM FLAT MEDIA ARRAY
      // ------------------------------------------------------

      if (
        memory.media &&
        memory.media.length
      ) {
        const index =
          memory.media.findIndex(
            (media) =>
              media.id === mediaId
          );

        if (index !== -1) {
          removedMedia =
            removedMedia ||
            memory.media[index];

          memory.media.splice(
            index,
            1
          );
        }
      }

      if (!removedMedia) {
        return res.status(404).json({
          message:
            "Media item not found",
        });
      }

      // ------------------------------------------------------
      // UPDATE MEDIA COUNT
      // ------------------------------------------------------

      memory.mediaCount =
        Math.max(
          0,
          (memory.mediaCount || 1) - 1
        );

      // ------------------------------------------------------
      // UPDATE COVER IMAGE
      // ------------------------------------------------------

      if (
        memory.coverImage ===
        removedMedia.url
      ) {
        const nextMedia =
          memory.timeline
            .flatMap(
              (timeline) =>
                timeline.media || []
            )[0];

        memory.coverImage =
          nextMedia
            ? nextMedia.url
            : "";
      }

      await memory.save();

      // ------------------------------------------------------
      // DELETE FROM CLOUDINARY
      // ------------------------------------------------------

      if (removedMedia.publicId) {
        try {
          await cloudinary.uploader.destroy(
            removedMedia.publicId,
            {
              resource_type: "auto",
            }
          );
        } catch (err) {
          console.error(
            `Failed to delete Cloudinary file: ${removedMedia.publicId}`,
            err.message
          );
        }
      }

      return res.json({
        message:
          "Media deleted",

        memory,
      });
    } catch (error) {
      console.error(
        "Media deletion failed:",
        error
      );

      return res.status(500).json({
        message: error.message,
      });
    }
  }
);

// ============================================================
// DELETE MEMORY
// DELETE /api/memories/:id
// ============================================================
router.delete(
  "/:id",
  protect,
  async (req, res) => {
    const userId =
      req.user._id.toString();

    const { id } = req.params;

    try {
      const memory =
        await Memory.findOneAndDelete({
          _id: id,
          userId,
        });

      if (!memory) {
        return res.status(404).json({
          message:
            "Memory not found",
        });
      }

      // Get media from flat array first,
      // then fallback to timeline.
      const allMedia =
        memory.media?.length
          ? memory.media
          : memory.timeline?.flatMap(
              (timeline) =>
                timeline.media || []
            ) || [];

      // ------------------------------------------------------
      // DELETE CLOUDINARY FILES
      // ------------------------------------------------------

      for (const media of allMedia) {
        if (!media.publicId) {
          continue;
        }

        try {
          await cloudinary.uploader.destroy(
            media.publicId,
            {
              resource_type: "auto",
            }
          );
        } catch (err) {
          console.error(
            `Failed to delete Cloudinary file: ${media.publicId}`,
            err.message
          );
        }
      }

      return res.json({
        message:
          "Memory and associated media deleted successfully",
      });
    } catch (error) {
      console.error(
        "Memory deletion failed:",
        error
      );

      return res.status(500).json({
        message: error.message,
      });
    }
  }
);

export default router;