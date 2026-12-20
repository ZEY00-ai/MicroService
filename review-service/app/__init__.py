import logging
from dotenv import load_dotenv
from flask import Flask, jsonify
from app.database import init_db
from app.observability import install
from flask_cors import CORS
from app.routes.review_routes import review_bp


def create_app():
    load_dotenv()

    app = Flask(__name__)
    CORS(app)
    app.logger.setLevel(logging.INFO)

    # Log JSON, X-Request-Id, access log, dan /health (menggantikan route /health lama).
    install(app, "review-service")

    init_db()
    app.register_blueprint(review_bp)

    @app.errorhandler(404)
    def not_fould(_error):
        return jsonify({"message": "Endpoint tidak ditemukan"}), 404

    @app.errorhandler(405)
    def method_not_allowed(_error):
        return jsonify({"message": "method tidak di izinkan untuk endpoint ini"}), 405

    return app