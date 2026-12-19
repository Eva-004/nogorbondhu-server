
const express = require("express");
const { ObjectId } = require("mongodb");

const announcementRoutes = (db) => {
  const router = express.Router();

  const announcementCollection = db.collection("announcements");

  // Get all announcements
  router.get("/", async (req, res) => {
    try {
      const announcements = await announcementCollection
        .find()
        .sort({ createdAt: -1 })
        .toArray();

      res.status(200).send(announcements);
    } catch (error) {
      res.status(500).send({
        message: "Failed to fetch announcements",
      });
    }
  });

  // Create announcement
  router.post("/", async (req, res) => {
    try {
      const {
        title,
        description,
        category,
        priority,
        targetLevel,
        area,
        locality,
        upazila,
        district,
        division,
        startAt,
        endAt,
        isPublished,
      } = req.body;

      if (!title || !description || !category || !priority || !targetLevel) {
        return res.status(400).send({
          message: "Required fields are missing",
        });
      }

      const locationFields = {
        area,
        locality,
        upazila,
        district,
        division,
      };

      const locationOrder = [
        "area",
        "locality",
        "upazila",
        "district",
        "division",
      ];

      const targetIndex = locationOrder.indexOf(targetLevel);

      if (targetLevel !== "nationwide" && targetIndex === -1) {
        return res.status(400).send({
          message: "Invalid target level",
        });
      }

      if (targetLevel === "nationwide") {
        Object.keys(locationFields).forEach((key) => {
          locationFields[key] = "";
        });
      } else {
        const requiredFields = locationOrder.slice(targetIndex);

        const missingLocation = requiredFields.some(
          (field) => !locationFields[field]?.trim()
        );

        if (missingLocation) {
          return res.status(400).send({
            message: "Complete the selected location and its parent locations",
          });
        }
      }

      const startDate = new Date(startAt);
      const endDate = new Date(endAt);

      if (
        !startAt ||
        !endAt ||
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime()) ||
        endDate <= startDate
      ) {
        return res.status(400).send({
          message: "Invalid announcement schedule",
        });
      }

      const announcement = {
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        targetLevel,
        ...locationFields,
        startAt: startDate,
        endAt: endDate,
        isPublished: Boolean(isPublished),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const result = await announcementCollection.insertOne(announcement);

      res.status(201).send({
        message: "Announcement created successfully",
        insertedId: result.insertedId,
      });
    } catch (error) {
      res.status(500).send({
        message: "Failed to create announcement",
      });
    }
  });

  // Update announcement
  router.patch("/:id", async (req, res) => {
    try {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid announcement ID",
        });
      }

      const allowedFields = [
        "title",
        "description",
        "category",
        "priority",
        "targetLevel",
        "area",
        "locality",
        "upazila",
        "district",
        "division",
        "startAt",
        "endAt",
        "isPublished",
      ];

      const updateData = {};

      allowedFields.forEach((field) => {
        if (req.body[field] !== undefined) {
          updateData[field] = req.body[field];
        }
      });

      if (Object.keys(updateData).length === 0) {
        return res.status(400).send({
          message: "No update data provided",
        });
      }

      if (updateData.startAt !== undefined) {
        updateData.startAt = new Date(updateData.startAt);
      }

      if (updateData.endAt !== undefined) {
        updateData.endAt = new Date(updateData.endAt);
      }

      updateData.updatedAt = new Date();

      const result = await announcementCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updateData }
      );

      if (!result.matchedCount) {
        return res.status(404).send({
          message: "Announcement not found",
        });
      }

      res.status(200).send({
        message: "Announcement updated successfully",
      });
    } catch (error) {
      res.status(500).send({
        message: "Failed to update announcement",
      });
    }
  });

  // Delete announcement
  router.delete("/:id", async (req, res) => {
    try {
      const { id } = req.params;

      if (!ObjectId.isValid(id)) {
        return res.status(400).send({
          message: "Invalid announcement ID",
        });
      }

      const result = await announcementCollection.deleteOne({
        _id: new ObjectId(id),
      });

      if (!result.deletedCount) {
        return res.status(404).send({
          message: "Announcement not found",
        });
      }

      res.status(200).send({
        message: "Announcement deleted successfully",
      });
    } catch (error) {
      res.status(500).send({
        message: "Failed to delete announcement",
      });
    }
  });

  return router;
};

module.exports = announcementRoutes;
