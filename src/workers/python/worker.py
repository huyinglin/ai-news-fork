"""
Python Temporal Worker
T017: Setup Python Worker entry point
"""

import asyncio
import os
from temporalio.client import Client
from temporalio.worker import Worker

# Import activities
from activities import analyzer
from activities import youtube_analyzer


async def main():
    """Main entry point for the Python worker."""
    temporal_address = os.getenv("TEMPORAL_ADDRESS", "localhost:7233")

    # Create client connected to server
    client = await Client.connect(temporal_address)

    # Create worker with activities
    worker = Worker(
        client,
        task_queue="python-queue",
        activities=[
            # Core AI analysis
            analyzer.analyze_repo_data,
            # YouTube video analysis (009-youtube-analysis)
            youtube_analyzer.translate_to_chinese,
            youtube_analyzer.generate_video_summary,
            youtube_analyzer.extract_key_points,
            youtube_analyzer.analyze_youtube_video,
            youtube_analyzer.extract_video_hotspots,
        ],
    )

    print(f"Python Worker started, listening on task queue: python-queue")
    print(f"Connected to Temporal at: {temporal_address}")

    # Run the worker
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
